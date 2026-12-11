#include "action_header.h"

ACTION_IMPL(logout)
{
    Helper helper(tid, &POST, &PARAMS);

    SUser* session = helper.getSession();

    if(session==NULL)
    {
        JSON::Object ret;
        ret.set("error", JSON::Value(1));
        helper.Write(ret.stringify(false));
        return;
    }

    std::string ses = session->session;
    // Also removes the rights of an LDAP user and file access tokens
    session->mStr.clear();
    session->id = SESSION_ID_INVALID;

    helper.releaseAll();
    // May fail if the session is still used by another request. It has no rights anymore in any case.
    Server->getSessionMgr()->RemoveSession(ses);

    JSON::Object ret;
    ret.set("success", JSON::Value(true));
    helper.Write(ret.stringify(false));
}
