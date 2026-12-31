#pragma once

#include <memory>
#include <vector>
#include "../Interface/Thread.h"
#include "../Interface/ThreadPool.h"
#include "../Interface/Mutex.h"
#include "../Interface/Condition.h"
#include "../urbackupcommon/sha2/sha2.h"

/**
* Calculates SHA-256 in a separate thread. init(), update() and finalize()
* have the same semantics as sha256_init(), sha256_update() and sha256_final()
* and must be called from a single thread.
* update() copies the data. finalize() waits for the digest.
*/
class AsyncSha256 : public IThread
{
public:
	AsyncSha256(size_t buffer_size);
	~AsyncSha256();

	void init();
	void update(const unsigned char* data, size_t len);
	void finalize(unsigned char* dig);

	void operator()();

private:
	AsyncSha256(const AsyncSha256&);
	AsyncSha256& operator=(const AsyncSha256&);

	void submit();
	void waitHashed();

	sha256_ctx ctx;

	std::vector<unsigned char> buffer;
	// Only used by the calling thread
	size_t buffer_pos;

	// Protected by mutex
	size_t submitted_pos;
	size_t hashed_pos;
	bool do_exit;

	std::auto_ptr<IMutex> mutex;
	std::auto_ptr<ICondition> cond_submitted;
	std::auto_ptr<ICondition> cond_hashed;
	THREADPOOL_TICKET ticket;
};
