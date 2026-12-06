/*************************************************************************
*    UrBackup - Client/Server backup system
*    Copyright (C) 2011-2016 Martin Raiber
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

#include "InternetClient.h"
#include "ServerList.h"

#include "../Interface/Server.h"
#include "../Interface/Mutex.h"
#include "../Interface/Condition.h"
#include "../Interface/SettingsReader.h"
#include "../Interface/ThreadPool.h"

#include "client.h"
#include "ClientService.h"

#include "../common/data.h"
#include "../urbackupcommon/fileclient/tcpstack.h"
#include "../urbackupcommon/InternetServiceIDs.h"
#include "../urbackupcommon/InternetServicePipe2.h"
#include "../urbackupcommon/internet_pipe_capabilities.h"
#include "../urbackupcommon/CompressedPipe2.h"
#include "../urbackupcommon/CompressedPipeZstd.h"
#include "../urbackupcommon/WebSocketPipe.h"

#include "../stringtools.h"

#ifndef _WIN32
#include "config.h"
#endif

#include <stdlib.h>
#include <memory.h>
#include <assert.h>

#include "../cryptoplugin/ICryptoFactory.h"

extern ICryptoFactory *crypto_fak;
const unsigned int pbkdf2_iterations=20000;

IMutex *InternetClient::mutex=NULL;
IMutex *InternetClient::onetime_token_mutex=NULL;
ICondition *InternetClient::wakeup_cond=NULL;
bool InternetClient::do_exit=false;
bool InternetClient::use_pool=false;
int64 InternetClient::last_any_lan_connection=0;
std::vector<InternetClient*> InternetClient::instances;


const unsigned int ic_lan_timeout=10*60*1000;
const unsigned int spare_connections=1;
const unsigned int ic_auth_timeout=10000;
const unsigned int ic_ping_timeout=6*60*1000;
const unsigned int ic_backup_running_ping_timeout=60*1000;
const unsigned int ic_restore_ping_timeout = 60 * 1000;
const int ic_sleep_after_auth_errs=2;

const char SERVICE_COMMANDS=0;
const char SERVICE_FILESRV=1;

namespace
{
	std::string formatServerForLog(const SServerConnectionSettings& ss)
	{
		if (next(ss.hostname, 0, "ws://") ||
			next(ss.hostname, 0, "wss://"))
		{
			return ss.hostname;
		}

		return "urbackup://"+ss.hostname+":"+convert(ss.port)
			+ (ss.proxy.empty() ? "" : (" via HTTP proxy " + ss.proxy));
	}
}

void InternetClient::init_mutex(void)
{
	mutex=Server->createMutex();
	wakeup_cond=Server->createCondition();
	onetime_token_mutex=Server->createMutex();
}

void InternetClient::destroy_mutex(void)
{
	Server->destroy(mutex);
	Server->destroy(wakeup_cond);
}

std::string InternetClientThread::generateRandomBinaryAuthKey(void)
{
	std::string key;
	key.resize(32);
	Server->secureRandomFill((char*)key.data(), 32);
	return key;
}

InternetClient::InternetClient(int server_id)
	: server_id(server_id), wait_for_local(true), connected(false), n_connections(0),
	last_lan_connection(0), update_settings(false), auth_err(0), status_msg("initializing"),
	retired(false), ticket(ILLEGAL_THREADPOOL_TICKET)
{
	server_settings.selected_server = 0;
	server_settings.internet_compress = true;
	server_settings.internet_encrypt = true;
	server_settings.internet_connect_always = false;
}

InternetClient* InternetClient::findInstance(int server_id)
{
	for(size_t i=0;i<instances.size();++i)
	{
		if(instances[i]->server_id==server_id
			&& !instances[i]->retired)
		{
			return instances[i];
		}
	}
	return NULL;
}

void InternetClient::hasLANConnection(const std::string& server_ident)
{
	IScopedLock lock(mutex);

	last_any_lan_connection=Server->getTimeMS();

	if(server_ident.empty())
	{
		return;
	}

	//Only a LAN connection to the internet server itself makes its internet connection
	//unnecessary. Other (or not yet identified) servers need their own connection
	for(size_t i=0;i<instances.size();++i)
	{
		if(!instances[i]->retired
			&& instances[i]->server_ident==server_ident)
		{
			instances[i]->last_lan_connection=Server->getTimeMS();
		}
	}
}

void InternetClient::setInternetServerIdentity(int server_id, const std::string& server_ident)
{
	if(server_ident.empty()
		|| !ServerList::setInternetIdent(server_id, server_ident))
	{
		return;
	}

	SServerEntry entry;
	if(!ServerList::getEntryById(server_id, entry)
		|| entry.ident!=server_ident)
	{
		//The internet settings were moved to the facet of the server
		updateSettings();
		return;
	}

	IScopedLock lock(mutex);
	InternetClient* instance = findInstance(server_id);
	if(instance!=NULL
		&& instance->server_ident!=server_ident)
	{
		Server->Log("Internet server of client facet "+convert(server_id)+" has identity " + server_ident, LL_INFO);
		instance->server_ident = server_ident;
	}
}

int64 InternetClient::timeSinceLastLanConnection()
{
	int64 ctime=Server->getTimeMS();
	IScopedLock lock(mutex);

	if(ctime>last_any_lan_connection)
	{
		return ctime-last_any_lan_connection;
	}
	else
	{
		return 0;
	}
}

bool InternetClient::isConnected(void)
{
	IScopedLock lock(mutex);
	for(size_t i=0;i<instances.size();++i)
	{
		if(!instances[i]->retired
			&& instances[i]->connected)
		{
			return true;
		}
	}
	return false;
}

bool InternetClient::isRetired()
{
	IScopedLock lock(mutex);
	return retired || do_exit;
}

void InternetClient::setHasConnection(bool b)
{
	IScopedLock lock(mutex);
	connected=b;
}

void InternetClient::newConnection(void)
{
	IScopedLock lock(mutex);
	++n_connections;
}

void InternetClient::rmConnection(void)
{
	IScopedLock lock(mutex);
	--n_connections;
	wakeup_cond->notify_all();
}

void InternetClient::updateSettings(void)
{
	//The internet settings of each server are in the settings.cfg of its facet
	ServerList::settingsChanged();

	IScopedLock lock(mutex);
	for(size_t i=0;i<instances.size();++i)
	{
		instances[i]->update_settings=true;
	}
	reconcileInstances();
	wakeup_cond->notify_all();
}

void InternetClient::setHasAuthErr(void)
{
	IScopedLock lock(mutex);
	++auth_err;
}

void InternetClient::resetAuthErr(void)
{
	IScopedLock lock(mutex);
	auth_err=0;
}

void InternetClient::reconcileInstances()
{
	if(do_exit)
	{
		return;
	}

	std::vector<SServerEntry> entries = ServerList::getEntries();

	for(size_t i=0;i<instances.size();++i)
	{
		InternetClient* instance = instances[i];
		if(instance->retired)
		{
			continue;
		}

		bool keep=false;
		for(size_t j=0;j<entries.size();++j)
		{
			if(entries[j].id==instance->server_id
				&& entries[j].internet)
			{
				keep=true;
				break;
			}
		}

		if(!keep)
		{
			Server->Log("Stopping internet connection of client facet "+convert(instance->server_id), LL_INFO);
			instance->retired=true;
		}
	}

	for(size_t j=0;j<entries.size();++j)
	{
		if(!entries[j].internet
			|| findInstance(entries[j].id)!=NULL)
		{
			continue;
		}

		InternetClient* instance = new InternetClient(entries[j].id);
		if(entries[j].internetServerConfirmed())
		{
			instance->server_ident = entries[j].ident;
		}
		//Internet only servers do not need to wait for a LAN connection
		instance->wait_for_local = entries[j].local;
		instances.push_back(instance);

		Server->Log("Starting internet connection of client facet "+convert(entries[j].id)
			+ (entries[j].name.empty() ? "" : (" (" + entries[j].name + ")")), LL_INFO);

		if(use_pool)
		{
			instance->ticket = Server->getThreadPool()->execute(instance, "internet client main");
		}
		else
		{
			Server->createThread(instance, "internet client main");
		}
	}
}

void InternetClient::operator()(void)
{
	Server->waitForStartupComplete();

	setStatusMsg("wait_local");
	{
		IScopedLock lock(mutex);
		doUpdateSettings();
	}

	if(Server->getServerParameter("internet_only_mode")!="true"
		&& wait_for_local)
	{
		const int64 wait_time_ms=180000;

		bool has_server;
		{
			IScopedLock lock(mutex);
			has_server = !server_settings.servers.empty();
		}

		if (has_server)
		{
			Server->Log("Internet only mode not enabled. Waiting for local server for " + FormatTime(wait_time_ms / 1000) + "...", LL_DEBUG);
		}
		int64 wait_starttime = Server->getTimeMS();
		while (Server->getTimeMS() - wait_starttime < wait_time_ms)
		{
			Server->wait(1000);
			{
				IScopedLock lock(mutex);
				if(do_exit || retired)
				{
					break;
				}
				if (update_settings)
				{
					doUpdateSettings();
					update_settings = false;

					if (!has_server
						&& !server_settings.servers.empty())
					{
						break;
					}
				}
			}
		}
	}
	else
	{
		Server->wait(1000);
	}

	IScopedLock lock(mutex);
	doUpdateSettings();
	while(!do_exit && !retired)
	{
		if(update_settings)
		{
			doUpdateSettings();
			update_settings=false;
		}
		if(server_settings.internet_connect_always || last_lan_connection==0 || Server->getTimeMS()-last_lan_connection>ic_lan_timeout)
		{
			if(!connected)
			{
				if(tryToConnect(&lock))
				{
					connected=true;
				}
				else
				{
					wakeup_cond->wait(&lock, ic_lan_timeout/2);
				}
			}
			else
			{
				if(n_connections<spare_connections &&
					server_settings.selected_server<server_settings.servers.size())
				{
					Server->getThreadPool()->execute(new InternetClientThread(this, NULL, server_settings, NULL), "internet client");
					++n_connections;
				}
				else
				{
					wakeup_cond->wait(&lock);
					if(auth_err>=ic_sleep_after_auth_errs)
					{
						lock.relock(NULL);
						Server->wait(ic_lan_timeout/2);
						lock.relock(mutex);
					}
				}
			}
		}
		else
		{
			status_msg="connected_local";
			wakeup_cond->wait(&lock, ic_lan_timeout);
		}
	}

	if(retired)
	{
		connected=false;
		status_msg="disabled";
	}
	//The instance stays in instances (connection threads may still use it). Deleted in stop()
}

void InternetClient::doUpdateSettings(void)
{
	// remember which server the connections go to, so it can be found again in the new list
	SServerConnectionSettings prev_server;
	bool has_prev_server = server_settings.selected_server < server_settings.servers.size();
	if (has_prev_server)
		prev_server = server_settings.servers[server_settings.selected_server];

	server_settings.servers.clear();

	SServerEntry entry;
	if(!ServerList::getEntryById(server_id, entry)
		|| !entry.internet)
	{
		Server->Log("Internet connection of client facet "+convert(server_id)+" not enabled", LL_DEBUG);
		return;
	}

	//A LAN connection of the server of the facet only makes the internet connection unnecessary
	//if that server is the internet server. That is known once it connected via internet
	server_ident = entry.internetServerConfirmed() ? entry.ident : std::string();

	const int default_facet_id = ServerList::getDefaultFacetId();

	std::string computername;
	server_settings.internet_connect_always=false;
	{
		std::auto_ptr<ISettingsReader> settings(Server->createFileSettingsReader(ServerList::getSettingsFn(server_id)));
		if(settings.get()==NULL)
		{
			Server->Log("Cannot open settings in InternetClient", LL_WARNING);
			return;
		}

		if(!settings->getValue("computername", &computername))
		{
			settings->getValue("computername_def", &computername);
		}

		std::string tmp;
		if( (settings->getValue("internet_connect_always", &tmp) || settings->getValue("internet_connect_always_def", &tmp) )
			&& tmp=="true")
		{
			server_settings.internet_connect_always=true;
		}
	}

	if(computername.empty()
		&& server_id!=default_facet_id)
	{
		//No name of its own for this server: the one of the default facet
		std::auto_ptr<ISettingsReader> settings(Server->createFileSettingsReader(ServerList::getDefaultSettingsFn()));
		if(settings.get()!=NULL
			&& !settings->getValue("computername", &computername))
		{
			settings->getValue("computername_def", &computername);
		}
	}

	if(computername.empty())
	{
		computername=(IndexThread::getFileSrv()->getServerName());
	}

	if(entry.internet_authkey.empty())
	{
		if(Server->getServerParameter("internet_only_mode")=="true" && server_id==default_facet_id)
		{
			Server->Log("Internet authentication key not configured. Please configure \"internet_authkey\".", LL_ERROR);
			exit(2);
		}
		else
		{
			Server->Log("Internet authentication key of client facet "+convert(server_id)+" not configured", LL_INFO);
		}
		return;
	}

	if(!entry.internet_server.empty())
	{
		std::string server_port = entry.internet_server_port.empty() ? "55415" : entry.internet_server_port;

		std::vector<std::string> server_names;
		Tokenize(entry.internet_server, server_names, ";");

		std::vector<std::string> server_ports;
		Tokenize(server_port, server_ports, ";");

		std::vector<std::string> server_proxies;
		Tokenize(entry.internet_server_proxy, server_proxies, ";");

		for(size_t i=0;i<server_names.size();++i)
		{
			SServerConnectionSettings connection_settings;
			connection_settings.hostname = server_names[i];
			if(i<server_ports.size())
			{
				connection_settings.port = static_cast<unsigned short>(atoi(server_ports[i].c_str()));
			}
			else if(!server_ports.empty())
			{
				connection_settings.port = static_cast<unsigned short>(atoi(server_ports[server_ports.size() - 1].c_str()));
			}
			if (i < server_proxies.size())
				connection_settings.proxy = server_proxies[i];
			else if(!server_proxies.empty())
				connection_settings.proxy = server_proxies[server_proxies.size()-1];

			server_settings.servers.push_back(connection_settings);
		}

		// The list may have changed (e.g. the server sent its addresses). New connections go to
		// servers[selected_server], so keep that pointing to the server we are connected to.
		if (has_prev_server)
		{
			server_settings.selected_server = 0;
			for (size_t i = 0; i < server_settings.servers.size(); ++i)
			{
				if (server_settings.servers[i].hostname == prev_server.hostname
					&& server_settings.servers[i].port == prev_server.port
					&& server_settings.servers[i].proxy == prev_server.proxy)
				{
					server_settings.selected_server = i;
					break;
				}
			}
		}
		server_settings.clientname=computername;
		server_settings.authkey=entry.internet_authkey;
	}
	else
	{
		if(Server->getServerParameter("internet_only_mode")=="true" && server_id==default_facet_id)
		{
			Server->Log("Internet server not configured. Please configure \"internet_server\".", LL_ERROR);
			exit(2);
		}
		else
		{
			Server->Log("Internet server of client facet "+convert(server_id)+" not configured", LL_INFO);
			connected = false;
		}
	}

	server_settings.internet_compress=entry.internet_compress;
	server_settings.internet_encrypt=entry.internet_encrypt;
}

bool InternetClient::tryToConnect(IScopedLock *lock)
{
	if(server_settings.servers.empty())
	{
		status_msg="no_server";
		return false;
	}

	for(size_t i=0;i<server_settings.servers.size();++i)
	{
		SServerConnectionSettings selected_server_settings = server_settings.servers[i];

		lock->relock(NULL);
		Server->Log("Trying to connect to internet server "+ formatServerForLog(selected_server_settings), LL_DEBUG);
		std::auto_ptr<CTCPStack> tcpstack(new CTCPStack(true));
		IPipe *cs = connect(selected_server_settings, *tcpstack);
		lock->relock(mutex);
		if(cs!=NULL)
		{
			server_settings.selected_server=i;
			Server->Log("Successfully connected.", LL_DEBUG);
			status_msg="connected";
			Server->getThreadPool()->execute(new InternetClientThread(this, cs, server_settings, tcpstack.release()), "internet client");
			++n_connections;
			return true;
		}
	}

	status_msg="connecting_failed";
	Server->Log("Connecting failed.", LL_DEBUG);
	return false;
}

THREADPOOL_TICKET InternetClient::start(bool p_use_pool)
{
	init_mutex();
	IScopedLock lock(mutex);
	use_pool = p_use_pool;
	reconcileInstances();
	return ILLEGAL_THREADPOOL_TICKET;
}

void InternetClient::stop(THREADPOOL_TICKET tt)
{
	std::vector<InternetClient*> stop_instances;
	{
		IScopedLock lock(mutex);
		do_exit=true;
		wakeup_cond->notify_all();
		stop_instances = instances;
	}

	if(!use_pool)
	{
		Server->wait(1000);
	}
	else
	{
		for(size_t i=0;i<stop_instances.size();++i)
		{
			if(stop_instances[i]->ticket!=ILLEGAL_THREADPOOL_TICKET)
			{
				Server->getThreadPool()->waitFor(stop_instances[i]->ticket);
			}
		}
		for(size_t i=0;i<stop_instances.size();++i)
		{
			delete stop_instances[i];
		}
		instances.clear();
	}

	destroy_mutex();
}

void InternetClient::addOnetimeToken(const std::string &token)
{
	if(token.size()<=sizeof(unsigned int)+1)
		return;

	unsigned int token_id;
	std::string token_str;

	memcpy(&token_id, token.data(), sizeof(unsigned int));
	token_str.resize(token.size()-sizeof(unsigned int));
	memcpy((char*)token_str.data(), token.data()+sizeof(unsigned int), token.size()-sizeof(unsigned int));

	IScopedLock lock(onetime_token_mutex);

	onetime_tokens.push(std::pair<unsigned int, std::string>(token_id, token_str) );
}

std::pair<unsigned int, std::string> InternetClient::getOnetimeToken(void)
{
	IScopedLock lock(onetime_token_mutex);
	if(!onetime_tokens.empty())
	{
		std::pair<unsigned int, std::string> ret=onetime_tokens.front();
		onetime_tokens.pop();
		return ret;
	}
	else
	{
		return std::pair<unsigned int, std::string>(0, std::string() );
	}
}


void InternetClient::clearOnetimeTokens()
{
	IScopedLock lock(onetime_token_mutex);
	while(!onetime_tokens.empty())
	{
		onetime_tokens.pop();
	}
}

std::string InternetClient::getStatusMsg()
{
	const int default_facet_id = ServerList::getDefaultFacetId();
	IScopedLock lock(mutex);
	InternetClient* instance = findInstance(default_facet_id);
	if(instance==NULL)
	{
		for(size_t i=0;i<instances.size();++i)
		{
			if(!instances[i]->retired)
			{
				instance = instances[i];
				break;
			}
		}
	}
	return instance!=NULL ? instance->status_msg : std::string("no_server");
}

std::string InternetClient::getStatusMsg(int p_server_id)
{
	IScopedLock lock(mutex);
	InternetClient* instance = findInstance(p_server_id);
	return instance!=NULL ? instance->status_msg : std::string("disabled");
}

void InternetClient::setStatusMsg(const std::string& msg)
{
	IScopedLock lock(mutex);
	status_msg=msg;
}

InternetClientThread::InternetClientThread(InternetClient* parent, IPipe *cs, const SServerSettings &server_settings, CTCPStack* tcpstack)
	: parent(parent), cs(cs), server_settings(server_settings), tcpstack(tcpstack)
{
	if (this->tcpstack == NULL)
		this->tcpstack = new CTCPStack(true);
}

InternetClientThread::~InternetClientThread()
{
	delete tcpstack;
}

char *InternetClientThread::getReply(CTCPStack *tcpstack, IPipe *pipe, size_t &replysize, unsigned int timeoutms)
{
	int64 starttime=Server->getTimeMS();
	char *buf = tcpstack->getPacket(&replysize);
	if (buf != NULL)
		return buf;

	while(Server->getTimeMS()-starttime<timeoutms)
	{
		std::string ret;
		size_t rc=pipe->Read(&ret, timeoutms);
		if(rc==0)
		{
			return NULL;
		}
		tcpstack->AddData((char*)ret.c_str(), ret.size());
		buf=tcpstack->getPacket(&replysize);
		if(buf!=NULL)
			return buf;
	}
	return NULL;
}

void InternetClientThread::operator()(void)
{
	bool finish_ok=false;
	bool rm_connection=true;

	if(cs==NULL)
	{
		int tries=10;
		while(tries>0 && cs==NULL)
		{
			cs = InternetClient::connect(server_settings.servers[server_settings.selected_server], *tcpstack);
			--tries;
			parent->setStatusMsg("connecting_failed");
			if(cs==NULL && tries>0)
			{
				Server->Log("Connecting to server "+ formatServerForLog(server_settings.servers[server_settings.selected_server]) + " failed. Retrying in 30s...", LL_INFO);
				Server->wait(30000);
			}
		}
		if(cs==NULL)
		{
			Server->Log("Connecting to server "+ formatServerForLog(server_settings.servers[server_settings.selected_server])
				+ " failed", LL_INFO);
			parent->rmConnection();
			parent->setHasConnection(false);
			parent->setStatusMsg("connecting_failed");
			return;
		}
		else
		{
			parent->setStatusMsg("connected");
		}
	}

	IPipe *comm_pipe=NULL;
	IPipe *comp_pipe=NULL;

	std::string challenge;
	unsigned int server_capa;
	unsigned int capa=0;
	int compression_level=6;
	unsigned int server_iterations;
	std::string authkey;
	std::string challenge_response;
	InternetServicePipe2* ics_pipe = new InternetServicePipe2();
	std::string hmac_key;
	std::string server_pubkey;
	bool destroy_cs = true;
	int64 proof_of_work_difficulty = 0;

	struct SDelBuf {
		SDelBuf(char* b) : b(b) {}
		~SDelBuf() { delete[] b; }
		char* b;
	};

	{
		char *buf;
		size_t bufsize;
		buf=getReply(tcpstack, cs, bufsize, ic_auth_timeout);	
		if(buf==NULL)
		{
			Server->Log("Error receiving challenge packet");
			checkHttp(cs, server_settings.servers[server_settings.selected_server].hostname);
			goto cleanup;
		}
		SDelBuf delBuf(buf);
		CRData rd(buf, bufsize);
		char id;
		if(!rd.getChar(&id)) 
		{
			Server->Log("Error reading id of challenge packet");
			goto cleanup;
		}
		if(id==ID_ISC_CHALLENGE)
		{
			if(!( rd.getStr(&challenge)
				&& rd.getUInt(&server_capa)
				&& rd.getInt(&compression_level)
				&& rd.getUInt(&server_iterations) ))
			{
				std::string error = "Not enough challenge fields -1";
				Server->Log(error, LL_ERROR);
				parent->setStatusMsg("error:"+error);
				goto cleanup;
			}

			if(!rd.getStr(&server_pubkey) || server_pubkey.empty())
			{
				std::string error = "No server public key. Server version probably not new enough.";
				Server->Log(error, LL_ERROR);
				parent->setStatusMsg("error:"+error);
				goto cleanup;
			}

			if(challenge.size()<32)
			{
				std::string error = "Challenge not long enough -1";
				Server->Log(error, LL_ERROR);
				parent->setStatusMsg("error:"+error);
				goto cleanup;
			}

			if(server_capa & IPC_PROOF_OF_WORK)
			{
				if(!rd.getVarInt(&proof_of_work_difficulty) || proof_of_work_difficulty<=0)
				{
					std::string error = "Missing proof of work difficulty";
					Server->Log(error, LL_ERROR);
					parent->setStatusMsg("error:"+error);
					goto cleanup;
				}
			}
		}
		else
		{
			std::string error = "Unknown response id -2";
			Server->Log(error, LL_ERROR);
			parent->setStatusMsg("error:"+error);
			goto cleanup;
		}
	}
	
	{
		std::pair<unsigned int, std::string> token=parent->getOnetimeToken();

		CWData data;
		if(token.second.empty())
		{
			data.addChar(ID_ISC_AUTH2);
		}
		else
		{
			data.addChar(ID_ISC_AUTH_TOKEN2);
		}

		data.addString(server_settings.clientname);

		std::string client_challenge=generateRandomBinaryAuthKey();

		if(token.second.empty())
		{
			std::auto_ptr<IECDHKeyExchange> ecdh_key_exchange(crypto_fak->createECDHKeyExchange());

			std::string shared_key = ecdh_key_exchange->getSharedKey(server_pubkey);
			if (shared_key.empty())
			{
				Server->Log("Error calculating ECDH shared key from server public key", LL_ERROR);
				goto cleanup;
			}
			authkey=server_settings.authkey;
			std::string salt = challenge+client_challenge+ shared_key;
			hmac_key=crypto_fak->generateBinaryPasswordHash(authkey, salt, (std::max)(pbkdf2_iterations,server_iterations) );
			std::string hmac_l=crypto_fak->generateBinaryPasswordHash(hmac_key, challenge, 1);
			data.addString(hmac_l);
			data.addString(ecdh_key_exchange->getPublicKey());
		}
		else
		{
			authkey=token.second;
			hmac_key=crypto_fak->generateBinaryPasswordHash(authkey, challenge+client_challenge, 1 );
			std::string hmac_l=crypto_fak->generateBinaryPasswordHash(hmac_key, challenge, 1);
			data.addString(hmac_l);
			data.addUInt(token.first);
		}
		
		data.addString(client_challenge);
		data.addUInt(pbkdf2_iterations);

		if(!token.second.empty() && proof_of_work_difficulty)
			data.addString2(crypto_fak->performProofOfWork(challenge, static_cast<unsigned int>(proof_of_work_difficulty)));

		tcpstack->Send(cs, data);

		challenge_response=crypto_fak->generateBinaryPasswordHash(hmac_key, client_challenge, 1);
	}

	{
		char *buf;
		size_t bufsize;
		buf=getReply(tcpstack, cs, bufsize, ic_auth_timeout);	
		if(buf==NULL)
		{
			Server->Log("Error receiving authentication response");
			goto cleanup;
		}
		
		SDelBuf delBuf(buf);
		CRData rd(buf, bufsize);
		char id;
		if(!rd.getChar(&id)) 
		{
			Server->Log("Error reading id of authentication response");
			goto cleanup;
		}
		if(id==ID_ISC_AUTH_FAILED)
		{
			std::string errmsg="None";
			rd.getStr(&errmsg);
			int loglevel = LL_ERROR;
			if(errmsg=="Token not found")
			{
				parent->clearOnetimeTokens();
				loglevel=LL_INFO;
				parent->setStatusMsg("error:Temporary authentication failure: "+errmsg);
			}
			else
			{
				parent->setStatusMsg("error:Authentication failure: "+errmsg);
			}
			Server->Log("Internet server auth failed. Error: "+errmsg, loglevel);
			
			goto cleanup;
		}
		else if(id!=ID_ISC_AUTH_OK)
		{
			std::string error = "Unknown response id -1";
			Server->Log(error, LL_ERROR);
			parent->setStatusMsg("error:"+error);
			goto cleanup;
		}
		else
		{
			std::string hmac;
			rd.getStr(&hmac);
			if(hmac!=challenge_response)
			{
				std::string error = "Server authentification failed";
				Server->Log(error, LL_ERROR);
				parent->setStatusMsg("error:"+error);
				goto cleanup;
			}

			ics_pipe->init(cs, hmac_key);

			std::string new_token;
			while(rd.getStr(&new_token))
			{
				parent->addOnetimeToken(ics_pipe->decrypt(new_token));
			}
		}
	}

	{
		CWData data;
		data.addChar(ID_ISC_CAPA);

		if(server_settings.internet_encrypt )
			capa|=IPC_ENCRYPTED;

		if (server_settings.internet_compress)
		{
			if (server_capa & IPC_COMPRESSED)
				capa |= IPC_COMPRESSED;
#ifndef NO_ZSTD_COMPRESSION
			if (server_capa & IPC_COMPRESSED_ZSTD)
				capa |= IPC_COMPRESSED_ZSTD;
#endif
		}

		data.addUInt(capa);

		tcpstack->Send(ics_pipe, data);
	}

	comm_pipe=cs;
	
	if( capa & IPC_ENCRYPTED )
	{
		ics_pipe->setBackendPipe(comm_pipe);
		comm_pipe=ics_pipe;
	}
#ifndef NO_ZSTD_COMPRESSION
	if (capa & IPC_COMPRESSED_ZSTD)
	{
		comp_pipe = new CompressedPipeZstd(comm_pipe, compression_level);
		comm_pipe = comp_pipe;
	}
	else
#endif
	if( capa & IPC_COMPRESSED )
	{
		comp_pipe=new CompressedPipe2(comm_pipe, compression_level);
		comm_pipe=comp_pipe;
	}

	finish_ok=true;
	parent->resetAuthErr();

	while(true)
	{
		char *buf;
		size_t bufsize;

		unsigned int ping_timeout;
		if (next(server_settings.clientname, 0, "##restore##"))
		{
			ping_timeout = ic_restore_ping_timeout;
		}
		else if(ClientConnector::isBackupRunning())
		{
			ping_timeout=ic_backup_running_ping_timeout;
		}
		else
		{
			ping_timeout=ic_ping_timeout;
		}

		buf=getReply(tcpstack, comm_pipe, bufsize, ping_timeout);
		if(buf==NULL)
		{
			goto cleanup;
		}

		if(parent->isRetired())
		{
			delete[] buf;
			Server->Log("Closing internet connection (client facet "+convert(parent->getServerId())+" disabled)", LL_INFO);
			goto cleanup;
		}

		SDelBuf delBuf(buf);
		CRData rd(buf, bufsize);
		char id;
		if(!rd.getChar(&id)) 
		{
			goto cleanup;
		}
		if(id==ID_ISC_PING)
		{
			CWData data;
			data.addChar(ID_ISC_PONG);
			tcpstack->Send(comm_pipe, data);
		}
		else if(id==ID_ISC_CONNECT)
		{
			char service=0;
			rd.getChar(&service);

			if(service==SERVICE_COMMANDS || service==SERVICE_FILESRV)
			{
				CWData data;
				data.addChar(ID_ISC_CONNECT_OK);
				tcpstack->Send(comm_pipe, data);

				parent->rmConnection();
				rm_connection=false;
			}
			else
			{
				Server->Log("Client service not found", LL_ERROR);
				goto cleanup;
			}

			if(service==SERVICE_COMMANDS)
			{
				Server->Log("Started connection to SERVICE_COMMANDS", LL_DEBUG);
				ClientConnector clientservice;
				runServiceWrapper(comm_pipe, &clientservice);
				Server->Log("SERVICE_COMMANDS finished", LL_DEBUG);
				destroy_cs=clientservice.closeSocket();
				goto cleanup;
			}
			else if(service==SERVICE_FILESRV)
			{
				Server->Log("Started connection to SERVICE_FILESRV", LL_DEBUG);
				IndexThread::getFileSrv()->runClient(comm_pipe, NULL);
				Server->Log("SERVICE_FILESRV finished", LL_DEBUG);
				goto cleanup;
			}
		}
		else
		{
			Server->Log("Unknown command id", LL_ERROR);
			goto cleanup;
		}
	}

cleanup:
	if(destroy_cs)
	{
		delete comp_pipe;
		if(cs!=NULL)
			Server->destroy(cs);
		delete ics_pipe;
	}	
	if(!finish_ok)
	{
		parent->setHasAuthErr();
		Server->Log("InternetClient: Had an auth error");
	}
	if(rm_connection)
		parent->rmConnection();

	delete this;
}

void InternetClientThread::runServiceWrapper(IPipe *pipe, ICustomClient *client)
{
	PipeWakeupWrapper pipeWakeup(pipe);
	client->Init(Server->getThreadID(), pipe, server_settings.servers[server_settings.selected_server].hostname, &pipeWakeup);
	ClientConnector * cc=dynamic_cast<ClientConnector*>(client);
	if(cc!=NULL)
	{
		cc->setIsInternetConnection(parent->getServerId());
	}
	int64 last_retired_check=Server->getTimeMS();
	while(true)
	{
		int wtime=client->Run();
		if(wtime<0)
		{
			printInfo(pipe);
			return;
		}
		if (wtime < 10)
			wtime = 10;

		if(Server->getTimeMS()-last_retired_check>1000)
		{
			last_retired_check=Server->getTimeMS();
			if(parent->isRetired()
				&& !ClientConnector::isBackupRunning())
			{
				//Do not interrupt a running backup or restore. Close afterwards
				Server->Log("Closing internet command connection (client facet "+convert(parent->getServerId())+" disabled)", LL_INFO);
				printInfo(pipe);
				return;
			}
		}

		if(client->wantReceive())
		{
			if(pipe->isReadable(wtime))
			{
				client->ReceivePackets();
			}
			else if(pipe->hasError())
			{
				client->ReceivePackets();
				Server->wait(20);
			}
		}
		else
		{
			Server->wait(wtime);
		}
	}
}

void InternetClientThread::printInfo( IPipe * pipe )
{
	int64 transferred_bytes = pipe->getTransferedBytes();

	if(transferred_bytes>1*1024*1024) //1MB
	{
		Server->Log("Service finished. Transferred "+PrettyPrintBytes(transferred_bytes));

		IPipe* back_pipe= pipe;
		CompressedPipe2* comp_pipe = dynamic_cast<CompressedPipe2*>(pipe);

		if(comp_pipe!=NULL)
		{
			back_pipe=comp_pipe->getRealPipe();
		}

		int64 enc_overhead=0;
		InternetServicePipe2* isp2 = dynamic_cast<InternetServicePipe2*>(back_pipe);
		if(isp2!=NULL)
		{
			enc_overhead=isp2->getEncryptionOverheadBytes();
			Server->Log("Encryption overhead: "+PrettyPrintBytes(enc_overhead));
		}

		if(comp_pipe!=NULL)
		{
			int64 uncompr_transferred = comp_pipe->getUncompressedReceivedBytes()+comp_pipe->getUncompressedSentBytes();
			Server->Log("Transferred uncompressed: "+PrettyPrintBytes(uncompr_transferred)+" (ratio: "+convert((float)uncompr_transferred/(transferred_bytes-enc_overhead))+")");
			Server->Log("Average sent paket size: "+PrettyPrintBytes(comp_pipe->getUncompressedSentBytes()/comp_pipe->getSentFlushes()));
		}
	}
}

void InternetClientThread::checkHttp(IPipe* pipe, const std::string& hostname)
{
	if (!pipe->Write("GET / HTTP/1.1\r\nHost: " + hostname + "\r\n\r\n", 5000))
		return;

	char buf[512];
	const size_t rc = pipe->Read(buf, sizeof(buf), 5000);
	if (rc == 0)
		return;

	std::string data(buf, rc);

	Server->Log("HTTP response: " + data+ ". Connected to HTTP port?", LL_INFO);

	if (next(data, 0, "HTTP/1.1"))
	{
		Server->Log("Probably mistakenly configured to connect to a HTTP port", LL_ERROR);
		parent->setStatusMsg("error:Probably mistakenly configured to connect to a HTTP port");
	}
}

IPipe * InternetClient::connect(const SServerConnectionSettings & selected_server_settings, CTCPStack& tcpstack)
{
#if defined(_WIN32) || defined(WITH_OPENSSL)
	std::string proxy = selected_server_settings.proxy;
	if (!proxy.empty())
	{
		bool ssl = false;
		if (next(proxy, 0, "http://"))
		{
			ssl = false;
			proxy = proxy.substr(7);
		}
		else if (next(proxy, 0, "https://"))
		{
			ssl = true;
			proxy = proxy.substr(8);
		}
		
		std::string authorization;
		if (proxy.find("@") != std::string::npos)
		{
			std::string udata = getuntil("@", proxy);
			proxy = getafter("@", proxy);

			std::string username = getuntil(":", udata);
			std::string password = getafter(":", udata);
			std::string adata = username + ":" + password;

			authorization = "Proxy-Authorization: Basic " + base64_encode(reinterpret_cast<const unsigned char*>(adata.c_str()), static_cast<unsigned int>(adata.size()))+"\r\n";
		}

		unsigned short port = ssl ? 443 : 80;
		if (proxy.find(":") != std::string::npos)
		{
			port = static_cast<unsigned short>(watoi(getafter(":", proxy)));
			proxy = getuntil(":", proxy);
		}

		IPipe* cs;
		if (ssl)
			cs = Server->ConnectSslStream(proxy, port, 10000);
		else
			cs = Server->ConnectStream(proxy, port, 10000);

		if (cs == NULL)
			return cs;

		std::string connect_data = "CONNECT " + selected_server_settings.hostname + ":" + convert(selected_server_settings.port) + " HTTP/1.1\r\n"
			+"Host: "+ selected_server_settings.hostname+"\r\n"
			+ authorization+"\r\n";

		if (!cs->Write(connect_data))
		{
			Server->destroy(cs);
			return NULL;
		}

		char buf[512];
		int64 starttime = Server->getTimeMS();
		int state = 0;
		std::string state_data;
		int http_code = 0;
		do
		{
			size_t rc = cs->Read(buf, sizeof(buf), 10000);

			if (rc == 0)
			{
				break;
			}

			Server->Log("Proxy buf size " + convert(rc) + " content: " + buf, LL_DEBUG);

			for (size_t i = 0; i < rc; ++i)
			{
				char ch = buf[i];
				switch (state)
				{
				case 0:
				{
					if (ch == ' ')
					{
						if (strlower(state_data) != "http/1.1"
							&& strlower(state_data) != "http/1.0")
						{
							Server->Log("Unknown HTTP protocol: " + state_data, LL_ERROR);
							Server->destroy(cs);
							return NULL;
						}
						state_data.clear();
						++state;
					}
					else
						state_data += ch;
				}break;
				case 1:
				{
					if (ch == ' ')
					{
						http_code = watoi(state_data);
						state_data.clear();
						++state;
					}
					else
						state_data += ch;
				}break;
				case 2:
				{
					if (ch == '\n')
					{
						if (http_code != 200)
						{
							Server->Log("HTTP proxy returned error code " + convert(http_code) + " message \"" + state_data + "\"", LL_ERROR);
							Server->destroy(cs);
							return NULL;
						}
						state_data.clear();
						++state;
					}
					else if (ch != '\r')
					{
						state_data += ch;
					}
				} break;
				case 3:
				{
					if (ch == '\n')
					{
						if (i + 1 < rc)
						{
							Server->Log("Remaining buf pos " + convert(i) + " is " + convert(rc - i - 1), LL_DEBUG);
							tcpstack.AddData(&buf[i + 1], rc - i - 1);
						}
						else
						{
							Server->Log("No remaining buf", LL_DEBUG);
						}
						return cs;
					}
					else if (ch != '\r')
					{
						++state;
					}
				} break;
				case 4:
				{
					if (ch == '\n')
					{
						state = 3;
					}
				}break;
				default:
				{
					assert(false);
					Server->destroy(cs);
					return NULL;
				}break;
				}
			}

		} while (Server->getTimeMS() - starttime < 10000);

		Server->Log("Timeout connecting via http proxy");

		Server->destroy(cs);
		return NULL;
	}
	else if(next(selected_server_settings.hostname, 0, "ws://") ||
		next(selected_server_settings.hostname, 0, "wss://") )
	{
		std::string hostname;
		bool ssl;
		if (next(selected_server_settings.hostname, 0, "ws://"))
		{
			ssl = false;
			hostname = selected_server_settings.hostname.substr(5);
		}
		else
		{
			ssl = true;
			hostname = selected_server_settings.hostname.substr(6);
		}

		std::string authorization;
		if (hostname.find("@") != std::string::npos)
		{
			std::string udata = getuntil("@", hostname);
			hostname = getafter("@", hostname);

			std::string username = getuntil(":", udata);
			std::string password = getafter(":", udata);
			std::string adata = username + ":" + password;

			authorization = "Authorization: Basic " + base64_encode(reinterpret_cast<const unsigned char*>(adata.c_str()), static_cast<unsigned int>(adata.size())) + "\r\n";
		}

		unsigned short port = ssl ? 443 : 80;
		std::string loc;
		if (hostname.find(":") != std::string::npos)
		{
			std::string port_str = getafter(":", hostname);
			if(port_str.find("/")!=std::string::npos)
			{
				port = static_cast<unsigned short>(watoi(getuntil("/", port_str)));
				loc = getafter("/", port_str);
			}
			else
			{
				port = static_cast<unsigned short>(watoi(port_str));
			}
			
			hostname = getuntil(":", hostname);
		}
		else if (hostname.find("/") != std::string::npos)
		{
			loc = getafter("/", hostname);
			hostname = getuntil("/", hostname);
		}

		if (loc.empty() || 
			loc[0] != '/')
			loc = "/" + loc;

		IPipe* cs;
		if (ssl)
			cs = Server->ConnectSslStream(hostname, port, 10000);
		else
			cs = Server->ConnectStream(hostname, port, 10000);

		if (cs == NULL)
			return cs;

		unsigned char websocket_key[16];
		Server->secureRandomFill(reinterpret_cast<char*>(websocket_key), sizeof(websocket_key));

		std::string websocket_key_str = base64_encode(websocket_key, sizeof(websocket_key));

		cs->Write(std::string("GET ")+loc+" HTTP/1.1\r\n"
			"Host: "+hostname+"\r\n"
			"Upgrade: websocket\r\n"
			"Connection: Upgrade\r\n" +
			authorization +
			"Sec-WebSocket-Key: "+ websocket_key_str+"\r\n"
			"Sec-WebSocket-Protocol: urbackup2, urbackup\r\n"
			"Sec-WebSocket-Version: 13\r\n\r\n");

		char buf[512];

		int64 resp_timeout = 30000;

		int64 starttime = Server->getTimeMS();
		int state = 0;
		std::string header;
		std::string pipe_add;
		bool has_header = false;
		do
		{
			size_t read = cs->Read(buf, sizeof(buf), 10000);

			if (read > 0)
			{
				for (size_t i = 0; i < read; ++i)
				{
					char ch = buf[i];
					if (state == 0)
					{
						if (ch == '\r')
							state = 1;
						else if (ch == '\n')
							state = 2;
						else
							state = 0;
					}
					else if (state == 1)
					{
						if (ch == '\n')
							state = 2;
						else
							state = 0;
					}
					else if (state == 2)
					{
						if (ch == '\r')
							state = 3;
						else if (ch == '\n')
							state = 4;
						else
							state = 0;
					}
					else if (state == 3)
					{
						if (ch == '\n')
							state = 4;
						else
							state = 0;
					}
					else if (state == 4)
					{
						pipe_add.assign(buf + i, read - i);
						has_header = true;
						break;
					}

					header += ch;
				}

				if (state == 4)
				{
					has_header = true;
				}
			}
		} while (!has_header &&
			Server->getTimeMS() - starttime < resp_timeout);


		if (!has_header)
		{
			Server->Log("Timeout connecting via web socket");
			Server->destroy(cs);
			return NULL;
		}

		if (!next(header, 0, "HTTP/1.1 101"))
		{
			Server->Log("Error connecting via web socket. Response: " + header, LL_ERROR);
			Server->destroy(cs);
			return NULL;
		}

		std::vector<std::string> headers;
		Tokenize(getafter("\n", header), headers, "\n");
		str_map header_map;
		for (size_t i = 0; i < headers.size(); ++i)
		{
			std::string key = strlower(getuntil(":", headers[i]));
			header_map[key] = trim(getafter(":", headers[i]));
		}

		// urbackup2: extended payload lengths in network byte order
		const std::string ws_protocol = strlower(header_map["sec-websocket-protocol"]);
		const bool rfc_lengths = ws_protocol == "urbackup2";

		if (!rfc_lengths
			&& ws_protocol != "urbackup")
		{
			Server->Log("Unknown web socket protocol \"" + header_map["sec-websocket-protocol"] + "\"", LL_ERROR);
			Server->destroy(cs);
			return NULL;
		}

		if (strlower(header_map["upgrade"]) != "websocket")
		{
			Server->Log("Unknown web socket upgrade value \"" + header_map["upgrade"] + "\"", LL_ERROR);
			Server->destroy(cs);
			return NULL;
		}

		if (strlower(header_map["connection"]) != "upgrade")
		{
			Server->Log("Unknown web socket connection value \"" + header_map["connection"] + "\"", LL_ERROR);
			Server->destroy(cs);
			return NULL;
		}

		std::string accept_key = header_map["sec-websocket-accept"];

		std::string expected_accept_key = websocket_key_str + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

		std::string sha_bin = crypto_fak->sha1Binary(expected_accept_key);

		expected_accept_key = base64_encode(reinterpret_cast<const unsigned char*>(sha_bin.data()), static_cast<unsigned int>(sha_bin.size()));

		if (accept_key != expected_accept_key)
		{
			Server->Log("Web socket accept key wrong. Expected " + expected_accept_key + " got "+accept_key, LL_ERROR);
			Server->destroy(cs);
			return NULL;
		}

		return new WebSocketPipe(cs, true, false, pipe_add, true, rfc_lengths);
	}
#endif
	
	return Server->ConnectStream(selected_server_settings.hostname,
		selected_server_settings.port, 10000);
}