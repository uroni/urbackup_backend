/*************************************************************************
*    UrBackup - Client/Server backup system
*    Copyright (C) 2011-2021 Martin Raiber
*
*    This program is free software: you can redistribute it and/or modify
*    it under the terms of the GNU Affero General Public License as published by
*    the Free Software Foundation, either version 3 of the License, or
*    (at your option) any later version.
*
*    This program is distributed in the hope that it will be useful,
*    but WITHOUT ANY WARRANTY; without even the implied warranty of
*    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
*    GNU Affero General Public License for more details.
*
*    You should have received a copy of the GNU Affero General Public License
*    along with this program.  If not, see <http://www.gnu.org/licenses/>.
**************************************************************************/

#include "AsyncSha256.h"
#include "../Interface/Server.h"
#include <algorithm>
#include <string.h>

namespace
{
	const size_t submit_size = 16 * 1024;
}

AsyncSha256::AsyncSha256(size_t buffer_size)
	: buffer(buffer_size), buffer_pos(0), submitted_pos(0), hashed_pos(0), do_exit(false),
	mutex(Server->createMutex()), cond_submitted(Server->createCondition()),
	cond_hashed(Server->createCondition())
{
	sha256_init(&ctx);
	ticket = Server->getThreadPool()->execute(this, "image hash");
}

AsyncSha256::~AsyncSha256()
{
	{
		IScopedLock lock(mutex.get());
		do_exit = true;
		cond_submitted->notify_all();
	}
	Server->getThreadPool()->waitFor(ticket);
}

void AsyncSha256::init()
{
	waitHashed();
	sha256_init(&ctx);
}

void AsyncSha256::update(const unsigned char* data, size_t len)
{
	while (len > 0)
	{
		if (buffer_pos == buffer.size())
		{
			waitHashed();
		}

		size_t tocopy = (std::min)(len, buffer.size() - buffer_pos);
		memcpy(&buffer[buffer_pos], data, tocopy);
		buffer_pos += tocopy;
		data += tocopy;
		len -= tocopy;

		// submitted_pos is only modified by this thread
		if (buffer_pos - submitted_pos >= submit_size)
		{
			submit();
		}
	}
}

void AsyncSha256::finalize(unsigned char* dig)
{
	waitHashed();
	sha256_final(&ctx, dig);
}

void AsyncSha256::submit()
{
	IScopedLock lock(mutex.get());
	submitted_pos = buffer_pos;
	cond_submitted->notify_all();
}

void AsyncSha256::waitHashed()
{
	if (buffer_pos != submitted_pos)
	{
		submit();
	}

	IScopedLock lock(mutex.get());
	while (hashed_pos != submitted_pos)
	{
		cond_hashed->wait(&lock);
	}

	buffer_pos = 0;
	submitted_pos = 0;
	hashed_pos = 0;
}

void AsyncSha256::operator()()
{
	IScopedLock lock(mutex.get());
	while (true)
	{
		while (hashed_pos == submitted_pos
			&& !do_exit)
		{
			cond_submitted->wait(&lock);
		}

		if (do_exit)
		{
			break;
		}

		size_t start = hashed_pos;
		size_t end = submitted_pos;

		lock.relock(NULL);
		sha256_update(&ctx, &buffer[start], static_cast<unsigned int>(end - start));
		lock.relock(mutex.get());

		hashed_pos = end;

		if (hashed_pos == submitted_pos)
		{
			cond_hashed->notify_all();
		}
	}
}
