g.main_nav_pos=5;
g.loading=false;
g.lang="-";
g.startup=true;
g.no_tab_mouse_click=false;
g.tabberidx=-1;
g.progress_stop_id=-1;
g.current_version=2005003800;
g.status_show_all=false;
g.ldap_login=false;
g.datatable_default_config={};
g.maximized=false;

g.languages=[ 
			    { l: "Deutsch", s: "de" },
				{ l: "English", s: "en" }, 
				{ l: "Español", s: "es" },
				{ l: "Français", s: "fr" },
				{ l: "Россия", s: "ru"},
				{ l: "简体中文", s: "zh_CN" },
				{ l: "繁体中文", s: "zh_TW" },
				{ l: "فارسی", s: "fa" },
				{ l: "українська мова", s: "uk" },
				{ l: "Português do Brasil", s: "pt_BR" },
				{ l: "slovenský jazyk", s: "sk"},
				{ l: "Nederlands", s: "nl" },
				{ l: "norsk", s: "no_NO" },
				{ l: "Italiano", s: "it_IT" },
				{ l: "České", s: "cs_CZ" },
				{ l: "Türk", s: "tr" },
				{ l: "Português", s: "pt" },
				{ l: "Svensk", s: "sv" },
				{ l: "Română", s: "ro" },
				{ l: "Suomi", s: "fi" },
				{ l: "Polski", s: "pl" }
			];

g.languages.sort(function (a,b) { if(a.l>b.l) return 1; if(a.l<b.l) return -1; return 0; } );	

		
function init_datatables()
{		
	g.datatable_default_config = {
				"scrollX": true,
				"iDisplayLength" : 25,
				"sDom" : 'r<"pull-left"f><"clear"><"pull-left"l><"pull-right"B>tip',
				"buttons": [
					{
						extend: 'colvis', className: 'btn btn-default'
					},
					{ extend: 'copy', className: 'btn btn-default glyphicon glyphicon-duplicate'
					},
					{ extend: 'csv', className: 'btn btn-default glyphicon glyphicon-save-file'
					},
					{ extend: 'excel', className: 'btn btn-default glyphicon glyphicon-list-alt'
					},
					{ extend: 'pdf', className: 'btn btn-default glyphicon glyphicon-file'
					},
					{ extend: 'print', className: 'btn btn-default glyphicon glyphicon-print'
					}
				],
				"sPaginationType": "full_numbers",
				//"sScrollX": "100%",
				"bScrollCollapse": true,
				"bStateSave": true,
				"iCookieDuration": 365*60*60*24,
				"oLanguage": {
					"oPaginate": {
						"sFirst": trans("First"),
						"sLast": trans("Last"),
						"sNext": trans("Next"),
						"sPrevious": trans("Previous")
					},
					"sEmptyTable": trans("No data available in table"),
					"sInfo": trans("Showing _START_ to _END_ of _TOTAL_ entries"),
					"sInfoEmpty": trans("Showing 0 to 0 of 0 entries"),
					"sInfoFiltered": trans("(filtered from _MAX_ total entries)"),
					"sInfoThousands": trans("sInfoThousands"),
					"sLengthMenu": trans("Show _MENU_ entries"),
					"sProcessing": trans("Processing..."),
					"sSearch": trans("Search:"),
					"sZeroRecords": trans("No matching records found"),
					buttons: {
						colvis: trans("Show/hide columns")
					}
				},
				select: true
	};
}


function getStoredSession()
{
	try
	{
		return window.sessionStorage && sessionStorage.getItem("urbackup_session") || "";
	}
	catch(e)
	{
		return "";
	}
}

function storeSession(ses)
{
	try
	{
		if(!window.sessionStorage) return;
		if(ses)
			sessionStorage.setItem("urbackup_session", ses);
		else
			sessionStorage.removeItem("urbackup_session");
	}
	catch(e)
	{
	}
}

function startup()
{
	clearTimeout(g.refresh_timeout);
	g.refresh_timeout=-1;
	//Resume the session of this tab if the page was reloaded
	g.session=getStoredSession();
	showUserMenu(null);
	I('main_nav').innerHTML="";
	I('nav_pos').innerHTML="";
	
	if(!startLoading()) return;
	
	var available_langs="langs=";
	for(var i=0;i<g.languages.length;++i)
	{
		available_langs+=g.languages[i].s;
		if(i+1<g.languages.length)
			available_langs+=",";
	}
	
	new getJSON("login", available_langs, try_anonymous_login);
}

function switch_to_www2()
{
	var d = new Date();
	d.setTime(d.getTime() + 10*365*24*60*60*1000);
	var path = location.pathname.substring(0, location.pathname.lastIndexOf("/")+1);
	document.cookie="urbackup_www2=1; expires="+d.toUTCString()+"; path="+path;
	window.location.href="www2/";
}


function refresh_page()
{
	if(g.last_action=="status")
	{
		show_status1();
	}
	else if(g.last_action=="progress")
	{
		show_progress1();
	}
	else
	{
		g.last_function(clone(g.last_data));
		build_main_nav();
	}
}


function change_lang_select()
{
	var selidx=I('change_lang_select').selectedIndex;
	
	var cookie_lang = g.languages[selidx].s;
	
	var d = new Date();
	d.setTime(d.getTime() + 365*24*60*60*1000);		
	document.cookie="urbackup_lang="+cookie_lang+"; expires="+d.toUTCString()+"";
	if(window.localStorage)
	{
		window.localStorage.setItem('urbackup_lang', cookie_lang);
	}
	
	change_lang(cookie_lang, true);
}


function change_lang(l, refresh)
{
	g.lang=l;
	
	var c="<select id=\"change_lang_select\" class=\"form-control input-sm\" onchange=\"change_lang_select()\">";
	for(var i=0;i<g.languages.length;++i)
	{
		if(g.languages[i].s==l)
		{
			c+="<option selected=\"selected\">"+g.languages[i].l+"</option>";
		}
		else
		{
			c+="<option>"+g.languages[i].l+"</option>";
		}
	}
	c+="</select>";
	
	I('languages').innerHTML=c;
	
	window.curr_trans=window.translations[l];

	I('switch_www2').innerHTML=trans("switch_to_www2");

	if(refresh)
	{
		refresh_page();
	}
	
	init_datatables();
}


function try_anonymous_login(data)
{
	stopLoading();
	
	if(g.startup)
	{
		var lang="en";
		for(var i=0;i<g.languages.length;++i)
		{
			if(g.languages[i].s.toLowerCase()==data.lang.toLowerCase())
			{
				lang=g.languages[i].s;
				break;
			}
		}
		g.startup=false;
		
		cookie_lang = getCookie("urbackup_lang");
		
		if(!cookie_lang && window.localStorage)
		{
			cookie_lang = localStorage.getItem("urbackup_lang");
		}
		
		if(cookie_lang)
		{
			change_lang(cookie_lang, false);
		}
		else
		{		
			change_lang(lang, false);
		}
	}
	
	if(data.upgrading_database)
	{
		data.upgrade_error_text=trans("upgrade_error_text");
		var ndata=dustRender("upgrade_error", data);
		if(g.data_f!=ndata)
		{
			$("#data_f").empty();
			I('data_f').innerHTML=ndata;
			g.data_f=ndata;
		}
		return;
	}
	
	if(data.creating_filescache)
	{
		data.creating_filescache_text=trans("creating_filescache_text");
		var ndata=dustRender("file_cache_error", data);
		if(g.data_f!=ndata)
		{
			$("#data_f").empty();
			I('data_f').innerHTML=ndata;
			g.data_f=ndata;
		}
		return;
	}
	
	if(!g.maximized)
	{
		if(document.cookie.indexOf("bootstrap_maximize=true")!=-1
			|| (window.localStorage && localStorage.getItem("bootstrap_maximize")==="true") )
		{
			g.maximize_or_minimize();
		}
		else
		{
			I('maximize').innerHTML=trans('Maximize'); 
		}
	}
	
	if(trans("about") && I("about_link"))
	{
		I("about_link").innerHTML = trans("about");
		I("logout_link").innerHTML = trans("logout");
	}
	
	var params;
	var hash = location.href.split('#').splice(1).join('#');
	if(hash.length>0)
	{
		params = deparam(hash);
	}
	if(params && params.token_data && params.clientname)
	{
		window.location.hash="";
		file_access(params);
	}
	else
	{		
		if(data.success)
		{
			g.session=data.session;
			storeSession(g.session);
			if(data.status)
			{
				setAllowedNavItems(data);
				showUserMenu(data.username);
			}
			build_main_nav();
			show_status1();
		}
		else
		{
			g.session="";
			storeSession("");
			
			if(data.ldap_enabled)
			{
				g.ldap_enabled=true;
			}
			
			var ndata=dustRender("login");
			if(g.data_f!=ndata)
			{
				$("#data_f").empty();
				I('data_f').innerHTML=ndata;
				g.data_f=ndata;
			}
			
			if(data.admin_only)
			{
				I('username_row').style.display="none";
				I('username').value = data.admin_only;
				I("password").focus();
			}
			else
			{
				I('username').focus();
			}
		}
	}
}

function file_access(params)
{
	var p = "clientname="+encodeURIComponent(params.clientname);
	p+="&token_data="+encodeURIComponent(params["token_data"]);
	
	for(var i=0;;++i)
	{
		if(params["tokens"+i])
		{
			p+="&tokens"+i+"="+encodeURIComponent(params["tokens"+i]);
		}
		else
		{
			break;
		}
	}	
	
	if(params["path"])
	{
		p+="&path="+encodeURIComponent(base64_decode_dash(params["path"])).replace(/\//g,"%2F");
		p+="&is_file="+params["is_file"];
		p+="&sa=files";
	}

	if(!startLoading()) return;
	new getJSON("backups", p, show_backups2);
}

function startLoading()
{
	if(g.loading)
		return false;
	
	NProgress.start();
	g.loading=true;
	SetLoadingCursor();
	return true;
}

function stopLoading()
{
	NProgress.done();
	g.loading=false;
	ResetCursor();
}


function build_main_nav()
{
	var ndata="";
	nav_items=["show_settings1", "show_statistics1", "show_logs1", "show_backups1", "show_progress1", "show_status1"];
	for(var i=0;i<nav_items.length;++i)
	{
		var found=false;
		if(!g.allowed_nav_items || g.allowed_nav_items.length==0)
			found=true;
		else
		{
			for(var j=0;j<g.allowed_nav_items.length;++j)
			{
				if(g.allowed_nav_items[j]==(i+1))
				{
					found=true;
					break;
				}
			}			
		}
		if(found)
		{
			var p="";
			if(g.nav_params && g.nav_params[i+1])
				p=g.nav_params[i+1];
			if(i+1==g.main_nav_pos)
			{
				ndata=dustRender("main_nav_sel", {func: nav_items[i], name: trans("nav_item_"+(i+1)), params: p})+ndata;
			}
			else
			{
				ndata=dustRender("main_nav", {func: nav_items[i], name: trans("nav_item_"+(i+1)), params: p})+ndata;
			}
		}
	}
	I('main_nav').innerHTML=ndata;

	$('.nav li a').on('click',function(){
		$('.navbar-collapse.in').collapse('hide');
	})
}

function multiplyTimeSpan(ts, m, allow_percent)
{
	ts = unescapeHTML(ts);
	var timespans = ts.split(";");
	
	var ret = "";
	for(var i=0;i<timespans.length;++i)
	{
		if(ret.length!=0)
		{
			ret+=";"
		}
		var idx = timespans[i].indexOf("@");
		if(idx!=-1)
		{
			var idx_pc = timespans[i].indexOf("%");
			if(idx_pc!=-1 && allow_percent )
			{
				var d=parseFloat(timespans[i].substr(0, idx_pc));
				ret+= (d*-1 - 1) + timespans[i].substr(idx, timespans[i].length - idx);
			}
			else
			{
				var d=parseFloat(timespans[i].substr(0, idx));
				
				if(d<-1 && m<1 && allow_percent)
				{
					ret+=(d*-1 -1)+"%";
				}
				else
				{
					ret+=d*m;
				}
				
				ret+=timespans[i].substr(idx, timespans[i].length - idx);
			}
		}
		else
		{
			var idx_pc = timespans[i].indexOf("%");
			if(idx_pc!=-1 && allow_percent )
			{
				var d=parseFloat(timespans[i].substr(0, idx_pc));
				ret+=d*-1 -1;
			}
			else
			{
				var d=parseFloat(timespans[i]);
				
				if(d<-1 && m<1 && allow_percent)
				{
					ret+=(d*-1 - 1)+"%";
				}
				else
				{
					ret+=d*m;
				}
			}
		}
	}
	
	return ret;
}

function makeTimeSpanNegative(ts)
{
	ts = unescapeHTML(ts);
	var timespans = ts.split(";");
	
	var ret = "";
	for(var i=0;i<timespans.length;++i)
	{
		if(ret.length!=0)
		{
			ret+=";"
		}
		var idx = timespans[i].indexOf("@");
		if(idx!=-1)
		{
			var d=parseFloat(timespans[i].substr(0, idx));
			if(d>0)
				d*=-1;
				
			ret+=d + timespans[i].substr(idx, timespans[i].length - idx);
		}
		else
		{
			d=parseFloat(timespans[i]);
			if(d>0)
				d*=-1;
				
			ret+=d;
		}
	}
	
	return ret;
}

function getParValue(p, val)
{
	if(p=="update_freq_incr"){ val=multiplyTimeSpan(val, 60.0*60.0); }
	if(p=="update_freq_full" || p=="update_freq_image_full" || p=="update_freq_image_incr")
		{ val=multiplyTimeSpan(val, 60.0*60.0*24.0); }
	if(p=="startup_backup_delay") val*=60;
	if(p=="local_speed") { if(val=="-" || val=="") val=0; else val=multiplyTimeSpan(val, (1024*1024)/8, true); }
	if(p=="internet_speed") { if(val=="-" || val=="") val=0; else val=multiplyTimeSpan(val, 1024/8, true); }
	if(p=="global_local_speed") { if(val=="-" || val=="") val=0; else val=multiplyTimeSpan(val, (1024*1024)/8, true); }
	if(p=="global_internet_speed") { if(val=="-" || val=="") val=0; else val=multiplyTimeSpan(val, 1024/8, true); }
	if(p=="update_stats_cachesize") val=Math.round(val*1024);
	if(p=="internet_file_dataplan_limit" || p=="internet_image_dataplan_limit") val=Math.round(val*1024*1024);

	return val;
}

function getPar(p)
{
	var obj=I(p);
	if(!obj) return "";
	if(obj.type=="checkbox" )
	{
		return "&"+p+"="+(obj.checked?"true":"false");
	}
	var val = getParValue(p, obj.value);
	return "&"+p+"="+encodeURIComponent(val+"");
}

function show_progress1(stop_backup)
{
	if(!stop_backup)
	{
		if(!startLoading()) return;
	}
	if(g.refresh_timeout!=-1)
	{
		clearTimeout(g.refresh_timeout);
	}
	g.refresh_timeout=0;
	show_progress11(true);
}


function show_progress11(manual_click)
{
	if(g.refresh_timeout==-1) return;
	clearTimeout(g.refresh_timeout);
	g.refresh_timeout=setTimeout(show_progress11, 10000);
	
	if(manual_click)
	{
		g.progress_cnt = 0;
	}
	else
	{
		g.progress_cnt += 1;
		
		if(g.progress_cnt>10)
		{
			g.progress_cnt = 0;
		}
	}	
	
	var pars="";
	if( g.progress_stop_id!=-1)
	{
		//alert(stop_clientid);
		pars="stop_clientid="+g.progress_stop_client_id+"&stop_id="+g.progress_stop_id;
		g.progress_stop_id=-1;
	}
	
	if(g.progress_cnt!=0)
	{
		if(pars.length>0) pars+="&";
		pars+="with_lastacts=0";
	}
	
	g.progress_first=true;
	new getJSON("progress", pars, manual_click ? show_progress2 : show_progress21);
	
	if(manual_click)
	{
		g.main_nav_pos=5;
		build_main_nav();
		I('nav_pos').innerHTML="";
	}
}

function show_progress21(data)
{
	if(I("show_progress") && !g.loading)
	{
		data.from_timeout=true;
		
		if(!data.lastacts)
		{
			data.lastacts = jQuery.extend(true, [], g.cached_lastacts);
		}
		
		show_progress2(data);
	}
}

function show_progress2(data)
{
	if(g.refresh_timeout==-1)
	{
		return;
	}
	if(g.main_nav_pos!=5) return;
	if(!I('show_progress') && !g.progress_first)
	{
		return;
	}
	
	g.progress_first=false;
	
	if(!data.from_timeout)
	{
		stopLoading();
	}
	
	var rows="";
	var tdata="";
	if(data.progress.length>0)
	{
		for(var i=0;i<data.progress.length;++i)
		{
			var action = data.progress[i].action;
			
			if(action==3 || action==4 || action==9)
			{
				data.progress[i].image=true;
			}
			
			if(action==8)
			{
				data.progress[i].file_restore=true;
			}
			
			if(action==10)
			{
				data.progress[i].client_update=true;
			}
			
			if(action==11 || action==12) //check database integrity, backup database
			{
				data.progress[i].show_details=true;
			}
			
			if(action==12) //backup database
			{
				data.progress[i].backups_interrupted=true;
			}
		
			data.progress[i].action=trans("action_"+data.progress[i].action);
			if(data.progress[i].pcdone>=0)
			{
				data.progress[i].percent=true;
			}
			else
			{
				data.progress[i].indexing=true;
			}
			
			if(action==14 || action==15 || action==11) //cleanup, check database integrity
			{
				data.progress[i].indexing=false;
			}
			
			if(data.progress[i].eta_ms>1000)
			{
				data.progress[i].eta = format_time_seconds(data.progress[i].eta_ms/1000);
			}
			else
			{
				data.progress[i].eta = "-";
			}
			
			if(data.progress[i].speed_bpms>1)
			{
				data.progress[i].speed = format_speed_bits(data.progress[i].speed_bpms*8000);
			}
			else
			{
				data.progress[i].speed = "-";
			}
			
			if(data.progress[i].total_bytes>=0)
			{
				data.progress[i].f_done_bytes = format_size(data.progress[i].done_bytes);
				data.progress[i].f_total_bytes = format_size(data.progress[i].total_bytes);
			}
			
			rows+=dustRender("progress_row", data.progress[i]);
		}
		tdata=dustRender("progress_table", {"rows": rows});
	}
	else
	{
		tdata=dustRender("progress_table_none");
	}
	
	if(data.lastacts && data.lastacts.length>0)
	{
		g.cached_lastacts = jQuery.extend(true, [], data.lastacts);
		
		rows="";
		for(var i=0;i<data.lastacts.length;++i)
		{
			var obj=data.lastacts[i];
			var action=0;
			var no_size=false;
			if(obj.restore!=0)
			{
				if(obj.image==0)
				{
					obj.file_restore=true;
					action=8;
				}
				else
				{
					action=9;
					obj.is_image=true;
				}
				no_size=true;
			}
			else if(obj.image==0)
			{
				if(obj.resumed==0)
				{
					if(obj.incremental>0)
						action=1;
					else
						action=2;
				}
				else
				{
					if(obj.incremental>0)
						action=5;
					else
						action=6;
				}
			}
			else
			{
				obj.is_image=true;
				
				if(obj.incremental>0)
					action=3;
				else
					action=4;				
			}
			var a="action_"+action;
			if(obj.del)
				a+="_d";
			obj.action=trans(a);
			if(no_size)
			{
				obj.size="-";
			}
			else
			{
				if(obj.size_bytes==-1)
					obj.size=trans("unknown");
				else
					obj.size=format_size(obj.size_bytes);
				if(obj.del)
					obj.size="-"+obj.size;
			}
			
			obj.duration/=60;
			obj.duration=Math.ceil(obj.duration);
			obj.duration+=" min";
			
			obj.backuptime = format_unix_timestamp(obj.backuptime);
						
			rows+=dustRender("lastacts_row", obj);
		}
		tdata+=dustRender("lastacts_table", {rows: rows});
	}
	
	tdata+="<span id='show_progress' style='display:none'></span>";
	
	if(g.data_f!=tdata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=tdata;
		g.data_f=tdata;
	}
	
	if(data.progress.length>0)
	{
		for(var i=0;i<data.progress.length;++i)
		{
			if(data.progress[i].past_speed_bpms.length>0)
			{
				data.progress[i].past_speed_bpms.push(data.progress[i].speed_bpms);
				$("#speed_sparkline_"+data.progress[i].id).sparkline(data.progress[i].past_speed_bpms,
					{disableTooltips: true});
			}
		}
	}
	
	I('nav_pos').innerHTML="";
	
	clearTimeout(g.refresh_timeout);
	g.refresh_timeout=setTimeout(show_progress11, 1000);
}


function show_settings1()
{
}


function show_statistics1()
{	
	if(!startLoading()) return;
	clearTimeout(g.refresh_timeout);
	g.refresh_timeout=-1;
	new getJSON("users", "", show_statistics2);
	new getJSON("usage", "", show_statistics3);
	
	g.main_nav_pos=2;
	g.settings_nav_pos=0;
	build_main_nav();
}


function show_statistics2(data)
{
	stopLoading();
	if(g.main_nav_pos!=2) return;

	if(I("statclient"))
	{
		$('#statclient').selectpicker('destroy');
	}
	
	var ndata="<div class=\"row\">";
	ndata+="<div class=\"col-sm-1\">";
	ndata+="<a class=\"btn btn-default\" href=\"javascript: show_statistics1()\">"+trans("overview")+"</a>";
	ndata+="</div>";
	if(data.users.length>0)
	{
		ndata+="<div class=\"col-sm-2\">";
		ndata+="<select onchange=\"stat_client()\" class=\"selectpicker\" data-live-search=\"true\" data-container=\"body\" id=\"statclient\">";
		if(g.settings_nav_pos<1)
		{
			ndata+="<option value=\"n\">"+trans("clients")+"</option>";
		}
		for(var i=0;i<data.users.length;++i)
		{		
			s="";
			if(g.settings_nav_pos==i+1)
			{
				s=" selected=\"selected\"";
			}
			ndata+="<option value=\""+i+"\""+s+">"+data.users[i].name+"</option>";					
		}
		ndata+="</select>";
		g.stat_data=data;
	}
	ndata+="</div>";
	ndata+="<br/>&nbsp<br/>";
	I('nav_pos').innerHTML=ndata;
	
	$('#statclient').selectpicker({});
}


function render_useagegraph_single(selectedIdx, idx, key, params)
{
	var ret="";
	if(selectedIdx==idx)
	{
		ret+="<strong>"+trans(key)+"</strong>";
	}
	else
	{
		ret+="<a href=\"javascript: createUsageGraph("+idx+", '"+params+"');\">"+trans(key)+"</a>";
	}
	return ret;
}
function render_sel_usagegraph(selectedIdx, params)
{
	var ret="<span style='float: right; z-Index: 100'>";
	ret+=render_useagegraph_single(selectedIdx, 0, "day", params);
	ret+=" | ";
	ret+=render_useagegraph_single(selectedIdx, 1, "month", params);
	ret+=" | ";
	ret+=render_useagegraph_single(selectedIdx, 2, "year", params);
	ret+="</span>";
	return ret;
}
function createUsageGraph(selectedIdx, params)
{
	var addUsagegraph = render_sel_usagegraph(selectedIdx, params);
	
	I('usagegraph').innerHTML = "<img src=\"images/indicator.gif\" />"+trans("loading")+"...";
	
	var scale;
	var dateFormat;
	var transKey;
	if(selectedIdx==1)
	{
		scale="m";
		dateFormat="%b";
		transKey="month";
	}
	else if(selectedIdx==2)
	{	
		scale="y";
		dateFormat="%y";
		transKey="year";
	}
	else
	{
		scale="d";
		dateFormat="%#d";
		transKey="day";
	}
	
	if(params.length>0)
	{
		params= "&" + params;
	}
	
	new loadGraph("usagegraph", "scale="+scale+params, "usagegraph", {pie: false, width: 640, height: 480, 
			title: trans("storage_usage_bar_graph_title"),
			colname1: trans(transKey),
			colname2: trans("storage_usage_bar_graph_colname2"),
			dateFormat: dateFormat },
		addUsagegraph);
}
function set_button_filename(buttons, text)
{
	for(var i=0;i<buttons.length;++i)
	{
		var cd = getISODatestamp();
		if(i==2)
		{
			cd+=".pdf";
		}
		else
		{
			cd+=".csv";
		}
		buttons[i].sFileName = text+" "+cd;
	}
	return buttons;
}
function show_statistics3(data)
{
	stopLoading();
	if(g.main_nav_pos!=2) return;
	var ndata="";
	var rows="";
	var used_total=0;
	var files_total=0;
	var images_total=0;
	for(var i=0;i<data.usage.length;++i)
	{
		var obj=data.usage[i];
		used_total+=obj.used;
		files_total+=obj.files;
		images_total+=obj.images;
		/*obj.used=format_size(obj.used);
		obj.files=format_size(obj.files);
		obj.images=format_size(obj.images);*/
		rows+=dustRender("stat_general_row", obj);
	}
	ndata=dustRender("stat_general", {rows: rows, used_total: format_size(used_total), files_total: format_size(files_total),
				images_total: format_size(images_total), ses: g.session, maximized: g.maximized});
	if(g.data_f!=ndata)
	{	
		$("#data_f").empty();
		I('data_f').innerHTML=ndata;
		new loadGraph("piegraph", "", "piegraph", {pie: true, width: 640, height: 900, 
			title: trans("storage_usage_pie_graph_title"), colname1: trans("storage_usage_pie_graph_colname1"), colname2: trans("storage_usage_pie_graph_colname2") }, "" );
		
		createUsageGraph(0, "");
		
		var datatable_config = jQuery.extend(true, {}, g.datatable_default_config);
		var sort_fun = function(idx)
		{
			var _idx = idx;			
			this.sort = function( source, type, val ) {
					if (type === 'set') {
						source["bsize"+idx] = val;
						source["bsize_display"+idx] = format_size(val)
						return;
					}
					else if (type === 'display') {
					  return source["bsize_display"+idx];
					}
					else if (type === 'filter') {
					  return source["bsize_display"+idx];
					}
					return source["bsize"+idx];
				};
		}
		
		datatable_config.aoColumnDefs =
			[ {
				"aTargets": [ 1 ],
				"mData": (new sort_fun(1)).sort
			},
			{
				"aTargets": [ 2 ],
				"mData": (new sort_fun(2)).sort
			},
			{
				"aTargets": [ 3 ],
				"mData": (new sort_fun(3)).sort
			}];
		
		datatable_config.aaSorting = [[ 3, "desc" ]];
		$("#statistics_table").dataTable(datatable_config);
		
		g.data_f=ndata;
	}
}

function stat_client(id, name)
{
	if(g.main_nav_pos!=2) return;
	
	var selidx=I('statclient').selectedIndex;
	if(selidx!=-1 && I('statclient').value!="n")
	{	
		var idx=I('statclient').value*1;
		var name=g.stat_data.users[idx].name;
		var id=g.stat_data.users[idx].id;
		g.settings_nav_pos=idx+1;
		g.data_f=dustRender("stat_user", {clientid: id, clientname: name, ses: g.session});
		$("#data_f").empty();
		I('data_f').innerHTML=g.data_f;
		createUsageGraph(0, "clientid="+id);
		show_statistics2(g.stat_data);
	}
}

g.status_action_add_hostname=0;
g.status_action_remove_hostname=1;
g.status_action_add_internetclient=2;
g.status_action_stop_show=3;
g.status_action_reset_error=4;
g.status_action_stop_show_new_version=5;
g.status_action_reset_client_uid=6;
function show_status1(hostname, action, remove_client, stop_client_remove)
{
	if(!startLoading()) return;
	clearTimeout(g.refresh_timeout);
	g.refresh_timeout=-1;
	var pars="";
	
	if(hostname && hostname.length>0)
	{
		if(pars!="")
		{
			pars+="&";
		}
		if(typeof action=="undefined" 
			|| action==g.status_action_add_hostname || action==g.status_action_remove_hostname)
		{
			pars+="hostname="+hostname;
			
			if(action==g.status_action_remove_hostname)
			{
				pars+="&remove=true";
			}
		}
		else if(action==g.status_action_add_internetclient)
		{
			pars+="clientname="+hostname;			
		}
		else if(action==g.status_action_stop_show)
		{
			pars+="stop_show="+hostname;
		}
		else if(action==g.status_action_reset_error)
		{
			pars+="reset_error="+hostname;
		}
		else if(action==g.status_action_stop_show_new_version)
		{
			pars+="stop_show_version="+hostname;
		}
		else if(action==g.status_action_reset_client_uid)
		{
			pars+="reset_client_uid="+hostname;
		}
	}
	else if(remove_client && remove_client.length>0)
	{
		if(pars!="") pars+="&";
		pars+="remove_client="+remove_client.join();
		
		if(stop_client_remove)
		{
			pars+="&stop_remove_client=true";
		}
	}
	new getJSON("status", pars, show_status2);
	
	g.main_nav_pos=6;
	build_main_nav();
	I('nav_pos').innerHTML="";
}


function build_client_download_select(client_downloads)
{
	var ret="";
	for(var i=0;i<client_downloads.length;++i)
	{
		ret+="<option value=\""+client_downloads[i].id+"\">"+client_downloads[i].name+"</option>";
	}
	return ret;
}

function show_status_check1()
{
	new getJSON("status_check", "", show_status_check2);
}

function show_status_check2(data)
{
	if(!I("delayed_status_errors")) return;

	var check_res="";
	if(data.dir_error
		&& (typeof data.dir_error_show === "undefined" || data.dir_error_show===true)  )
	{
		var ext_text="";
		var generic_text=true;
		if(data.dir_error_ext) ext_text=" ("+data.dir_error_ext+")";
		if(data.system_err) ext_text+=". "+data.system_err;
		
		if(data.dir_error_hint)
		{
			if(data.dir_error_hint=="volume_not_accessible")
			{
				ext_text+="<br>The entire drive is not accessible. If this is a network drive be aware that network drives are per user and UrBackup server runs as \"Local System\" user per default so it wont see your network drive. In this case you should use the UNC notation instead (\\\\servername\\share).";
			}
			else if(data.dir_error_hint=="folder_unc_access_denied")
			{
				ext_text+="<br>UrBackup is denied access to the network share, probably because it does not have the correct credentials to access the server. To setup UrBackup server to backup to a network share please see the FAQ: <a href=\"https://www.urbackup.org/faq.html#use_shares\">https://www.urbackup.org/faq.html#use_shares</a>";
			}
			else if(data.dir_error_hint=="dos_names_created")
			{
				ext_text+="<br>MS-DOS 8.3 compatibility names are created on the backup storage. This can lead to problems. You can disable 8.3 name generation by runnning <br>"
					+ "<code><pre>fsutil 8dot3name set "+data.dir_error_volume+" 1</pre></code><br>as administrator. UrBackup will stop showing this error after you run this command.";
			}
			else if(data.dir_error_hint=="err_file_system_case_insensitive")
			{
				ext_text+="<br>UrBackup Server is running on a operating system where file systems are usually case sensitive. Work-arounds for UrBackup to work with case insensitive backup storage are disabled."
					+"The backup storage is case insensitive, however. This might cause issues.";
			}
			else if(data.dir_error_hint=="err_file_system_special_windows_files_disallowed")
			{
				ext_text+="<br>UrBackup Server has trouble storing files named 'CON' to backup storage. When running on Windows UrBackup Server has work-arounds to avoid storing such files. "
					"Those work-arounds are disabled when not running on Windows, however. So if a client has files named like this, there might be issues with backups.";
			}
			else if(data.dir_error_hint=="err_long_create_failed")
			{
				var max_path_str="";
				if(data.max_path_str)
					max_path_str = " "+ data.max_path_str;
				ext_text+="<br>UrBackup Server has trouble storing files to backup storage with the maximum file name length it was compiled with"+max_path_str+
					". There might be issues when backing up files/folders with long file name.";
			}
			else
			{
				ext_text+="<br>"+data.dir_error_hint;
			}
		}
		
		if( data.dir_error_ext
			&& (data.dir_error_ext=="err_cannot_create_symbolic_links"
				|| data.dir_error_ext=="dos_names_created"
				|| data.dir_error_ext=="err_file_system_case_insensitive"
				|| data.dir_error_ext=="err_file_system_special_windows_files_disallowed"
				|| data.dir_error_ext=="err_long_create_failed") )
		{
			generic_text=false;
		}
		
		if(data.detail_err_str)
		{
			ext_text+="<br><br>Detailed error info:<br><pre>"+data.detail_err_str+"</pre>";
		}
		
		check_res+=dustRender("dir_error", {ext_text: ext_text, dir_error_text: trans("dir_error_text"), generic_text: generic_text,
											stop_show_key: data.dir_error_stop_show_key });
	}
	
	var tmpdir_error="";
	if(data.tmpdir_error
		&& (typeof data.tmpdir_error_show === "undefined" || data.tmpdir_error_show===true )  )
	{
		check_res+=dustRender("tmpdir_error", {tmpdir_error_text: trans("tmpdir_error_text"), stop_show_key: data.tmpdir_error_stop_show_key});
	}

	if(data.no_users
		&& (typeof data.no_users_show === "undefined" || data.no_users_show===true )  )
	{
		check_res+=dustRender("no_users", {no_users_text: trans("no_users_text"), stop_show_key: data.no_users_stop_show_key});
	}
	
	var virus_error="";
	if(data.virus_error
		&& (typeof data.virus_error_show === "undefined" || data.virus_error_show===true )  )
	{
		check_res+=dustRender("virus_error", {stop_show_key: data.virus_error_stop_show_key, virus_error_path: data.virus_error_path});
	}	
	I("delayed_status_errors").innerHTML = check_res;

	g.no_internet_server = data.no_internet_server ? true : false;
}

function show_status2(data)
{
	stopLoading();
	if(g.main_nav_pos!=6) return;
	
	var ndata="";
	var rows="";
	var removed_clients=[];
	for(var i=0;i<data.status.length;++i)
	{
		var obj=data.status[i];
		if(obj.no_backup_paths)
		{
			obj.file_style="warning";
			obj.file_ok_t=trans("no_backup_paths");
		}
		else if(obj.file_ok
			&& obj.last_filebackup_issues==0)
		{
			obj.file_style="success";
			obj.file_ok_t=trans("ok");
		}
		else if(obj.file_ok)
		{
			obj.file_style="warning";
			obj.file_ok_t=trans("completed_with_issues");
		}
		else if(obj.file_disabled)
		{
			obj.file_style="success";
			obj.file_ok_t=trans("disabled");
		}
		else
		{
			obj.file_style="danger";
			obj.file_ok_t=trans("no_recent_backup");
		}
		
		if(obj.image_not_supported)
		{
			obj.image_style="";
			obj.image_ok_t=trans("not_supported");
		}
		else
		{
			if(obj.image_ok)
			{
				obj.image_style="success";
				obj.image_ok_t=trans("ok");
			}
			else if(obj.image_disabled)
			{
				obj.image_style="success";
				obj.image_ok_t=trans("disabled");
			}
			else
			{
				obj.image_style="danger";
				obj.image_ok_t=trans("no_recent_backup");
			}
		}
			
		if(obj.online) obj.online=trans("yes");
		else obj.online=trans("no");
				
		obj.Action_remove_start="";
		obj.Action_remove_end="";
		
		if(data.remove_client)
		{
			obj.Actions_start="";
			obj.Actions_end="";
			
			if(obj.id=="-")
			{
				obj.Action_remove_start="<!--";
				obj.Action_remove_end="-->";
			}
		}
		else
		{
			obj.Actions_start="<!--";
			obj.Actions_end="-->";
		}
		
		obj.start_file_backup="";
		obj.start_image_backup="";
		
		if(obj.processes)
		{
			for(var j=0;j<obj.processes.length;++j)
			{
				var proc = obj.processes[j];
				if(proc.action>0 && proc.action<7)
				{
					if(proc.pcdone<0)
					{
						proc.indexing=true;
						proc.pcdone=0;
					}
					else
					{
						proc.percent=true;
					}
					
					if(proc.action==1 || proc.action==2 ||
						proc.action==5 || proc.action==6)
					{
						obj.start_file_backup+=dustRender("status_percent_done", proc);
					}
					else
					{
						obj.start_image_backup+=dustRender("status_percent_done", proc);
					}
				}
			}
		}
		
		obj.start_file_backup+="<span id=\"start_file_backup_"+obj.id+"\" style=\"display:none\" />";
		obj.start_image_backup+="<span id=\"start_image_backup_"+obj.id+"\" style=\"display:none\" />";
		
		if(obj.os_version_string)
		{
			obj.os_version_string = unescapeHTML(obj.os_version_string);
		}
		
		switch(obj.status)
		{
			case 0: obj.status="ok"; break;
			case 1: obj.status="incr_file"; break;
			case 2: obj.status="full_file"; break;
			case 3: obj.status="incr_image"; break;
			case 4: obj.status="full_image"; break;
			case 5: obj.status="resume_incr_file"; break;
			case 6: obj.status="resume_full_file"; break;
			case 8: obj.status="restore_file"; break;
			case 9: obj.status="restore_image"; break;
			case 10: obj.status=trans("starting"); break;
			case 11: obj.status=trans("ident_err")+" <a href=\"help.htm#ident_err\" target=\"_blank\">?</a>"; obj.online_add_status=true; break;
			case 12: obj.status=trans("too_many_clients_err"); obj.online_add_status=true; break;
			case 13: obj.status=trans("authentication_err"); obj.online_add_status=true; break;
			case 14:
				obj.status=trans("uid_changed_err"); obj.online_add_status=true;
				if(obj.uid && obj.uid.length>0)
					obj.reset_client_uid=true;
				break;
			case 15: obj.status=trans("authenticating"); break;
			case 16: obj.status=trans("exchanging_settings"); break;
			case 17: obj.status=trans("client_starting_up"); break;
			default: obj.status="&nbsp;";
		}
		
		if(data.allow_modify_clients)
		{
			obj.show_select_box=true;
			
			if(!data.no_images)
			{
				obj.allow_image_backup_start=true;
			}
			if(!data.no_file_backups)
			{
				obj.allow_file_backup_start=true;
			}
		}
		
		if(typeof obj.groupname==="undefined" 
			|| obj.groupname.length==0)
		{
			obj.groupname = trans("default_group");
		}
		
		if( obj.delete_pending && obj.delete_pending==1)
		{
			obj.remove_client=data.remove_client;
			removed_clients.push(obj);
		}
		else
		{
			if(!obj.rejected || g.status_show_all)
			{
				rows+=dustRender("status_detail_row", obj);
			}
		}
	}
	
	if(data.has_status_check)
	{
		show_status_check1();
	}
	
	var endian_info="";
	if(data.big_endian)
	{
		endian_info=dustRender("big_endian_info", {});
	}
	
	var nospc_stalled="";
	if(data.nospc_stalled)
	{
		nospc_stalled=dustRender("nospc_stalled", {nospc_stalled_text: trans("nospc_stalled_text")});
	}
	
	var database_error="";
	if(data.database_error)
	{
		database_error=dustRender("database_error", {database_error_text: trans("database_error_text")});
	}
	
	var nospc_fatal="";
	if(data.nospc_fatal)
	{
		nospc_fatal=dustRender("nospc_fatal", {nospc_fatal_text: trans("nospc_fatal_text")});
	}
	
	var dlt_mod_start="<!--";
	var dlt_mod_end="-->";
	if(data.allow_modify_clients)
	{
		dlt_mod_start="";
		dlt_mod_end="";
	}
	
	var extra_clients_rows="";
	
	if(data.extra_clients.length>0)
	{
		for(var i=0;i<data.extra_clients.length;++i)
		{
			var obj=data.extra_clients[i];
			
			if(obj.online) obj.online=trans("yes");
			else obj.online=trans("no");
			
			extra_clients_rows+=dustRender("status_detail_extra_row", obj);
		}
	}
	
	var status_can_show_all=false;
	var status_extra_clients=false;
	
	if(data.allow_extra_clients)
	{
		if(!g.status_show_all)
		{
			status_can_show_all=true;
		}
		if( data.extra_clients.length>0)
		{
			status_extra_clients=true;
		}
	}
	
	var allow_add_client=false;
	if(data.allow_add_client)
	{
		allow_add_client=true;
	}

	var modify_clients="";
	if(data.allow_modify_clients)
	{
		var rem_start="<!--";
		var rem_stop="-->";
		if(data.remove_client)
		{
			rem_start="";
			rem_stop="";
		}
		var no_images_start="";
		var no_images_stop="";
		if(data.no_images)
		{
			no_images_start="<!--";
			no_images_stop="-->";
		}
		var no_file_backups_start="";
		var no_file_backups_stop="";
		if(data.no_file_backups)
		{
			no_file_backups_start="<!--";
			no_file_backups_stop="-->";
		}
		var status_modify_params={rem_start: rem_start, rem_stop: rem_stop, backup_type_num: 0, no_images_start: no_images_start,
							      no_images_stop: no_images_stop, no_file_backups_start: no_file_backups_start, no_file_backups_stop: no_file_backups_stop };
								  
		modify_clients=dustRender("status_modify_clients", status_modify_params);
	}
	
	var show_select_box=false;
	if(data.allow_modify_clients)
	{
		show_select_box=true;
	}
	
	var status_client_download_windows="";
	var status_client_download_linux="";
	var status_client_download_mac="";
	var has_client_download=false;
	if(data.client_downloads)
	{
		var client_download_data=build_client_download_select(data.client_downloads);
		status_client_download_windows=dustRender("status_client_download", {download_clients: client_download_data, os: "windows", os_windows: true});
		status_client_download_linux=dustRender("status_client_download", {download_clients: client_download_data, os: "linux", os_linux: true});
		has_client_download=true;
	}
	
	g.server_identity = data.server_identity;
	g.server_pubkey = data.server_pubkey;
	
	ndata=dustRender("status_detail", {rows: rows, ses: g.session,
		nospc_stalled: nospc_stalled, nospc_fatal: nospc_fatal, endian_info: endian_info,
		extra_clients_rows: extra_clients_rows, status_can_show_all: status_can_show_all, status_extra_clients: status_extra_clients,
		show_select_box: show_select_box,
		server_identity: data.server_identity, modify_clients: modify_clients,
		dlt_mod_start: dlt_mod_start, dlt_mod_end: dlt_mod_end, internet_client_added: data.added_new_client, new_authkey: data.new_authkey, new_clientname: data.new_clientname,
		status_client_download_windows: status_client_download_windows, status_client_download_linux: status_client_download_linux,
		database_error: database_error, removed_clients_table: removed_clients.length>0, removed_clients: removed_clients,
		has_client_download: has_client_download, allow_add_client:allow_add_client});
	
	if(g.data_f!=ndata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=ndata;
		g.data_f=ndata;
		
		if(data.no_images)
		{
			show_hide_column('status_table', 7, false);
			show_hide_column('status_table', 9, false);
		}
		
		if(data.no_file_backups)
		{
			show_hide_column('status_table', 6, false);
			show_hide_column('status_table', 8, false);
		}
		
		var datatable_config = jQuery.extend(true, {}, g.datatable_default_config);
		
		for(var i=0;i<datatable_config.buttons.length;++i)
		{
			if(datatable_config.buttons[i].extend=="pdf")
			{
				var cols = [2, 3, 6 ];
				
				if(!data.no_images)
				{
					cols.push(7);
					cols.push(9);
				}
				
				if(!data.no_file_backups)
				{
					cols.push(6);
					cols.push(8);
				}
				
				datatable_config.buttons[i].exportOptions = { columns: cols };				
			}
			else if(datatable_config.buttons[i].extend!="colvis")
			{
				datatable_config.buttons[i].exportOptions = { columns: ':not(:first-child)' };
			}
		}
		
		datatable_config.aoColumnDefs = [
				{ "bVisible": false, "aTargets": [ 2, 4, 10, 11, 12 ]
				}];
				
		if(data.allow_modify_clients)
		{
			datatable_config.aoColumnDefs.push({ "bSortable": false, 'aTargets': [ 0 ] });
		}
		
		var colvis = datatable_config.buttons[0];
			
		colvis.columns = [ 2, 3, 4, 5 ];
		
		if(data.allow_modify_clients)
		{
			datatable_config.aoColumnDefs.push({ "bVisible": true, "aTargets": [0]});
		}
		
		if(!data.no_images)
		{
			colvis.columns.push(7);
			colvis.columns.push(9);
		}
		
		if(!data.no_file_backups)
		{
			colvis.columns.push(6);
			colvis.columns.push(8);
		}
		
		colvis.columns.push(10);
		colvis.columns.push(11);
		colvis.columns.push(12);
		
		
		var columns = [ 1 ];
		
		if(!data.no_file_backups)
			columns.push(6);		
		if(!data.no_images)
			columns.push(7);
		if(!data.no_file_backups)
			columns.push(8);		
		if(!data.no_images)
			columns.push(9);

		var date_sort_fun = function(idx)
		{
			var _idx = idx;			
			this.sort = function( source, type, val ) {
					if (type === 'set') {
						var hs = val.indexOf("<");
						var n1=val;
						var n2="";
						if(hs!=-1)
						{
							n1 = val.substr(0,hs);
							n2 = val.substr(hs);
						}
						source[idx] = n1;
						if(n1==="" || n1==="0" )
						{
							source["d"+idx] = trans("backup_never");
						}
						else
						{
							source["d"+idx] = format_unix_timestamp(n1);
						}
						source["d"+idx]+=n2;
						return;
					}
					else if (type === 'display') {
					  return source["d"+idx];
					}
					else if (type === 'filter') {
					  return source["d"+idx];
					}
					return source[idx];
				};
		}
		
		datatable_config.aoColumnDefs.push({
				"aTargets": [ 5 ],
				"mData": (new date_sort_fun(5)).sort
			} );
			
		if(!data.no_file_backups)
		{
			datatable_config.aoColumnDefs.push({
				"aTargets": [ 6 ],
				"mData": (new date_sort_fun(6)).sort
			} );
		}
		
		if(!data.no_images)
		{
			datatable_config.aoColumnDefs.push({
				"aTargets": [ 7 ],
				"mData": (new date_sort_fun(7)).sort
			} );
		}
		
		
		datatable_config.drawCallback = function(settings) {
			$('select[id^="startbackup_"]').filter(
				function() {
					$(this).selectpicker();
					$(this).prop('selectedIndex', -1);
				});
		};
		datatable_config.preDrawCallback = function(settings) {
			$('select[id^="startbackup_"]').filter(
				function() {
					$( ".bootstrap-select.open" ).removeClass("open");
				});
		};
		
		$("#status_table").dataTable(datatable_config);
		
		$("#download_client_windows").selectpicker();
		$("#download_client_mac").selectpicker();
		$("#download_client_linux").selectpicker();
	}
	
	if(data.curr_version_num)
	{
		g.checkForNewVersion(data.curr_version_num, data.curr_version_str);
	}
	else if(I('new_version_available'))
	{
		I('new_version_available').style="margin: 0; padding: 0; height: 0; visibility: hidden;";
	}
	
	if(data.has_ident_error_clients
		&& I("has_ident_error_clients")
		&& (typeof data.show_has_ident_error_clients==="undefined" || data.show_has_ident_error_clients===true) )
	{
		I('has_ident_error_clients').innerHTML=dustRender("has_ident_error_clients", {stop_show_key: data.has_ident_error_clients_stop_show_key} );
		I('has_ident_error_clients').style="visibility: visible";
	}
	else if(I('has_ident_error_clients'))
	{
		I('has_ident_error_clients').style="margin: 0; padding: 0; height: 0; visibility: hidden;";
	}
	
	g.status_show_all=false;
}

function stopShowError(stop_show_key)
{
	show_status1(stop_show_key, g.status_action_stop_show);
}

function resetStatusError(reset_key)
{
	show_status1(reset_key, g.status_action_reset_error);
}

function stopShowNewVersion(version_str)
{
	show_status1(version_str, g.status_action_stop_show_new_version);
}

g.checkForNewVersion = function(curr_version_num, curr_version_str)
{
	if(curr_version_num>g.current_version && I('new_version_available'))
	{
		I('new_version_available').innerHTML=dustRender("new_version_available", {new_version_number: curr_version_str} );
		I('new_version_available').style="visibility: visible";
	}
}

function getSiteURL()
{
	var site_url = location.protocol+'//'+location.host+location.pathname;

	if(site_url.endsWith("index.htm"))
	{
		site_url = site_url.slice(0, -9);
	}
	else if(site_url.endsWith("index.html"))
	{
		site_url = site_url.slice(0, -10);	
	}
	
	if(site_url.substr(site_url.length-1)!="/")
	{
		site_url+="/";
	}

	return site_url;
}

function downloadClientURL(clientid, authkey, os)
{
	if(authkey)
	{
		authkey = "&authkey="+encodeURIComponent(authkey);
	}
	else
	{
		authkey = "";
	}
	var ses = g.session;
	g.session=null;
	var ret = getSiteURL() + getURL("download_client", "clientid="+clientid+authkey+"&os="+os);
	g.session = ses;
	return ret;
}

function downloadClient(clientid, authkey, os)
{
	var selidx=-1;
	
	if(os && I('download_client_'+os))
	{
		selidx = I('download_client_'+os).selectedIndex;
	}
	
	if(selidx!=-1 || clientid!=-1)
	{
		if(authkey)
		{
			authkey = "&authkey="+encodeURIComponent(authkey);
		}
		else
		{
			authkey = "";
		}
		
		if(clientid==-1)
		{
			clientid = I('download_client_'+os).value;
			$("#download_client_"+os).prop('selectedIndex', -1);
		}
		
		location.href=getURL("download_client", "clientid="+clientid+authkey+"&os="+os);
	}
}


function addExtraClient()
{
	if(I('hostname').value.length==0)
	{
		alert(trans("enter_hostname"));
		I('hostname').focus();
		return;
	}
	
	show_status1(I('hostname').value);
}


function addInternetClient()
{
	if(I('clientname').value.length==0)
	{
		alert(trans("enter_clientname"));
		I('clientname').focus();
		return;
	}
	
	show_status1(I('clientname').value, g.status_action_add_internetclient);
}


function removeExtraClient(id)
{
	show_status1(id+"", g.status_action_remove_hostname);
}


function show_backups1()
{
	if(!startLoading()) return;
	clearTimeout(g.refresh_timeout);
	g.refresh_timeout=-1;
	new getJSON("backups", "", show_backups2);
	
	g.main_nav_pos=4;
	build_main_nav();
	I('nav_pos').innerHTML="";
}

function prepareBackupObj(data, obj, image)
{
	obj.size_bytes=format_size(obj.size_bytes);
	obj.incr=obj.incremental>0;
	if( obj.incr )
		obj.incr=trans("yes");
	else
		obj.incr=trans("no");
		
	var link_title="";
	var stopwatch_img="";
	
	if(obj.archive_timeout!=0)
	{
		link_title='title="'+trans("unarchived_in")+' '+format_time_seconds(obj.archive_timeout)+'"';
		stopwatch_img='<img src="images/stopwatch.png" />';
	}
	
	if(image && obj.id>0)
		obj.id*=-1;
	
	if(data.can_archive)
	{
		if( obj.archived>0 )
		{
			obj.archived='<span '+link_title+'><a href="#" onclick="unarchive_single('+obj.id+', '+data.clientid+'); return false;">☑</a>'+stopwatch_img+'</span>';
			obj.is_archived=true;
		}
		else
			obj.archived='<a href="#" onclick="archive_single('+obj.id+', '+data.clientid+'); return false;">☐</a>';
	}
	else
	{
		if( obj.archived>0 )
		{
			obj.archived='<span '+link_title+'>☑'+stopwatch_img+'</span>';
			obj.is_archived=true;
		}
		else
			obj.archived='☐';
	}
	
	obj.clientid=data.clientid;
	
	if(obj.backuptime!=0)
	{
		obj.backuptime = format_unix_timestamp(obj.backuptime);
	}
	else
	{
		obj.backuptime = "-";
	}
	
	if(image && obj.id<0)
		obj.id*=-1;
	
	return obj;
}

function show_backups2(data)
{
	stopLoading();
	var ndata="";
	
	if(data.session && g.session.length==0)
	{
		g.session=data.session;
	}
	
	if(data.delete_err)
	{
		var errmsg=trans(data.delete_err);
		if(errmsg==null)
		{
			errmsg=data.delete_err;
		}
		alert(trans("delete_err")+errmsg);
	}
	
	if(data.delete_now_err)
	{
		var errmsg=trans(data.delete_now_err);
		if(errmsg==null)
		{
			errmsg=data.delete_now_err;
		}
		alert(trans("delete_now_err")+errmsg);
	}
	
	if(data.err)
	{
		if(data.err=="access_denied")
		{
			ndata=dustRender("backups_access_denied", data);
		}
		else
		{
			ndata=dustRender("backups_error", {err: data.err});
		}
	}
	else if(data.clients)
	{
		var rows="";
		for(var i=0;i<data.clients.length;++i)
		{
			var obj=data.clients[i];
			if(obj.lastbackup==0)
				obj.lastbackup="-";
			else
				obj.lastbackup = format_unix_timestamp(obj.lastbackup);
			rows+=dustRender("backups_clients_row", obj);
		}
		ndata=dustRender("backups_clients", {rows: rows, ses: g.session});
	}
	else if(data.backups)
	{
		var rows="";
		for(var i=0;i<data.backups.length;++i)
		{
			data.backups[i] = prepareBackupObj(data, data.backups[i], false);			
		}
		
		for(var i=0;i<data.backup_images.length;++i)
		{
			data.backup_images[i] = prepareBackupObj(data, data.backup_images[i], true);
		}
		
		var show_client_breadcrumb=false;
		if(!data.token_authentication)
		{
			show_client_breadcrumb=true;
		}
		
		var has_actions=false;
		if(data.can_delete)
		{
			has_actions=true;
		}	
		
		ndata=dustRender("backups_backups", {backups: data.backups, backup_images: data.backup_images, ses: g.session, 
					clientname: data.clientname, clientid: data.clientid, show_client_breadcrumb: show_client_breadcrumb,
					has_actions: has_actions, can_delete: data.can_delete});
	}
	else if(data.files && !data.single_item)
	{
		if(data.image_backup_info)
		{
			data.backupid = -1*data.backupid;
		}
		
		if(data.files
			&& data.mount_in_progress)
		{
			tabMouseClickFiles(data.clientid,data.backupid, unescapeHTML(data.path), true);
			return;
		}
	
		var rows="";		
		var path=unescapeHTML(data.path);
		g.last_browse_backupid = data.backupid;
		g.last_browse_backuptime = data.backuptime;
		var els=path.split("/");
		var cp="";
		var curr_path="";
		
		var last_path="";
		for(var i=0;i<els.length-1;++i)
		{
			if(els[i].length>0)
			{
				last_path+="/"+els[i];
			}
		}
		
		if(els.length>1 && (els[1].length>0 || els.length>2))
		{
			cp+="<a href=\"javascript: tabMouseClickBackups("+data.clientid+", "+data.backupid+")\">"+format_unix_timestamp(data.backuptime)+"</a> > ";
		}
		else
		{
			cp+="<strong>"+format_unix_timestamp(data.backuptime)+"</strong>"
		}
		
		for(var i=0;i<data.files.length;++i)
		{
			var obj=data.files[i];
			if(obj.dir)
			{
				if(typeof obj.size !== "undefined"
					&& obj.size>0)
				{
					obj.size=format_size(obj.size);
				}
				else
				{
					obj.size="";
				}
				obj.proc="Files";
			}
			else
			{
				obj.size=format_size(obj.size);				
				obj.proc="FilesDL";
			}
			
			if(obj.creat==0)
			{
				obj.creat="-";
			}
			else
			{
				obj.creat=format_unix_timestamp(obj.creat);
			}
			
			if(obj.mod==0)
			{
				obj.mod="-";
			}
			else
			{	
				obj.mod=format_unix_timestamp(obj.mod);
			}
			
			if(obj.access==0)
			{
				obj.access="-";
			}
			else
			{	
				obj.access=format_unix_timestamp(obj.access);
			}
			
			obj.clientid=data.clientid;
			obj.backupid=data.backupid;
			obj.path=encodeURIComponent(path+"/"+obj.name).replace(/'/g,"%27");
			if(data.backupid>0)
			{
				obj.list_items=true;
			}
			
			data.files[i]=obj;
		}
		
		for(var i=0;i<els.length;++i)
		{
			if(els[i].length>0)
			{
				curr_path+="/"+els[i];
				if(i+1<els.length)
				{
					cp+="<a href=\"#\" onClick=\"tabMouseClickFiles("+data.clientid+","+data.backupid+",'"+(curr_path==""?"/":encodeURIComponent(curr_path).replace(/'/g,"%27"))+"'); return false\">"+els[i]+"</a>";
					if(i!=0)
					{
						cp+=" > ";
					}
				}
				else
				{
					cp+="<strong>"+els[i]+"</strong>";
				}
			}
		}
		
		var server_confirms_restore="false";
		if(data.server_confirms_restore)
		{
			server_confirms_restore="true";
		}
		
		var image_backup_info=null;
		if(data.image_backup_info)
		{
			image_backup_info = [prepareBackupObj(data, data.image_backup_info)];
			image_backup_info[0].volume_size = format_size(image_backup_info[0].volume_size);
		}	
		
		var folder_path = encodeURIComponent(path).replace(/'/g,"%27");
		var obj = {files: data.files, can_mount: data.can_mount, os_mount: data.os_mount, no_files: data.no_files,
			can_restore: data.can_restore, server_confirms_restore: server_confirms_restore,
			ses: g.session, clientname: data.clientname,
			clientid: data.clientid, cpath: cp, backuptime: format_unix_timestamp(data.backuptime),
			backupid: data.backupid, path: folder_path, folder_path: folder_path,
			image_backup_info: image_backup_info, mount_failed: data.mount_failed, mount_errmsg: data.mount_errmsg };
			
		if(!data.token_authentication)
		{
			obj.show_client_breadcrumb=true;
		}
			
		if( data.files.length>0
			&& !data.no_zip)
		{
			obj.download_zip=true;
		}
		
		if(data.restore_disabled_on_client
			&& data.backupid>0)
		{
			obj.restore_disabled_on_client=true;
			if(data.client_os
				&& data.client_os!="windows")
			{
				obj.restore_cmd=clientRestoreCommand(data.client_subname, data.backupid, path);
			}
		}
		
		ndata=dustRender("backups_files", obj);
	}
	else if(data.files && data.single_item)
	{
		if(data.path)
		{
			var path=unescapeHTML(data.path);
			
			var cp="";
			var folder_path="";

			var els=path.split("/");
			var curr_path="";
			
			var last_path="";
			for(var i=0;i<els.length-1;++i)
			{
				if(els[i].length>0)
				{
					last_path+="/"+els[i];
				}
			}
			
			if(g.last_browse_backupid)
			{
				if(els.length>1 && (els[1].length>0 || els.length>2))
				{	
					cp+="<a href=\"javascript: tabMouseClickBackups("+data.clientid+", "+g.last_browse_backupid+")\">"+format_unix_timestamp(g.last_browse_backuptime)+"</a> > ";
				}
				else
				{
					cp+="<strong>"+format_unix_timestamp(g.last_browse_backuptime)+"</strong>"
				}
			}
			
			for(var i=0;i<els.length;++i)
			{
				if(els[i].length>0)
				{
					curr_path+="/"+els[i];
					if(i+1<els.length)
					{
						folder_path+="/"+els[i];
						var proc = "tabMouseClickFiles";
						if(!g.last_browse_backupid)
						{
							proc = "tabMouseClickFilesAccess";
						}
						cp+="<a href=\"#\" onClick=\""+proc+"("+data.clientid+","+g.last_browse_backupid+",'"+(curr_path==""?"/":encodeURIComponent(curr_path).replace(/'/g,"%27"))+"'); return false\">"+els[i]+"</a>";
						
						if(i!=0)
						{
							cp+=" > ";
						}
					}
					else
					{
						cp+="<strong>"+els[i]+"</strong>";
					}
				}
			}
		}
		
		var items = [];
		
		var lastitemhash="-";
		var lastitemidx=-1;
		
		for(var i=0;i<data.files.length;++i)
		{
			var obj=data.files[i];
			if(obj.dir)
			{
				obj.size="&nbsp;";
				obj.proc="Files";
				obj.path=encodeURIComponent(path).replace(/'/g,"%27");
			}
			else
			{
				obj.size=format_size(obj.size);				
				obj.proc="FilesDL";
				obj.path=encodeURIComponent(path).replace(/'/g,"%27");
			}
			obj.clientid=data.clientid;
			
			if(obj.creat==0)
			{
				obj.creat="-";
			}
			else
			{
				obj.creat=format_unix_timestamp(obj.creat);
			}
			
			if(obj.mod==0)
			{
				obj.mod="-";
			}
			else
			{	
				obj.mod=format_unix_timestamp(obj.mod);
			}
			
			if(obj.access==0)
			{
				obj.access="-";
			}
			else
			{
				obj.access=format_unix_timestamp(obj.access);
			}
			
			obj.backuptime = format_unix_timestamp(obj.backuptime);
			
			obj.rowspan=1;
			obj.has_version=true;
			obj.version=1;
			
			if(obj.shahash && lastitemhash==obj.shahash)
			{
				items[lastitemidx].rowspan+=1;
				obj.has_version=false;
				obj.version=items[lastitemidx].version;
			}
			else if(obj.shahash)
			{
				lastitemidx=i;
				lastitemhash=obj.shahash;
			}
			
			if(obj.has_version)
			{
				for(var j=0;j<items.length;++j)
				{
					if(items[j].has_version)
					{
						items[j].version+=1;
					}
				}
			}
				
			items.push(obj);
		}
		
		var server_confirms_restore="false";
		if(data.server_confirms_restore)
		{
			server_confirms_restore="true";
		}
		
		var folder_path = encodeURIComponent(folder_path).replace(/'/g,"%27");
		var obj = {items: items, can_restore: data.can_restore, server_confirms_restore: server_confirms_restore,
			ses: g.session, clientname: data.clientname,
			clientid: data.clientid, cpath: cp,
			path: encodeURIComponent(path).replace(/'/g,"%27"), folder_path: folder_path };
			
		if(!data.token_authentication)
		{
			obj.show_client_breadcrumb=true;
		}
		
		ndata=dustRender("backup_item", obj);
	}
	
	if(g.data_f!=ndata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=ndata;
		g.data_f=ndata;
	}
}
function allowNewClient(clientid)
{
	if(confirm(trans("confirm_allow_new_client")))
	{
		show_status1(""+clientid, g.status_action_reset_client_uid);
	}
}
function tabMouseOver(obj)
{
	g.mouse_over_styles=[];
	var idx=0;
	for(var i=0;i<obj.childNodes.length;++i)
	{
		if(obj.childNodes[i].style)
		{
			if(idx>0)
			{
				if(obj.childNodes[i].id!="nomouseover")
				{
					g.mouse_over_styles.push({backgroundColor: obj.childNodes[i].style.backgroundColor, color: obj.childNodes[i].style.color});
					obj.childNodes[i].style.backgroundColor='blue';
					if(obj.childNodes[i].childNodes.length>0 && obj.childNodes[i].childNodes[0].nodeType==3)
					{
						obj.childNodes[i].style.color='white';
					}
				}
			}
			else
			{
				obj.childNodes[i].innerHTML="<img src=\"images/arr.png\" />";
			}
			++idx;
		}
	}
}
function tabMouseOut(obj)
{
	var idx=0;
	var mos=0;
	for(var i=0;i<obj.childNodes.length;++i)
	{
		if(obj.childNodes[i].style)
		{
			if(idx>0)
			{
				if(typeof g.mouse_over_styles[mos]!="undefined")
				{
					obj.childNodes[i].style.backgroundColor=g.mouse_over_styles[mos].backgroundColor;
					obj.childNodes[i].style.color=g.mouse_over_styles[mos].color;
				}
				++mos;
			}
			else
			{
				obj.childNodes[i].innerHTML="&nbsp;";
			}
			++idx;
		}
	}
	if(mos>0)
	{
		g.mouse_over_styles.length=0;
	}
}
function tabMouseClickClients(clientid)
{
	if(!startLoading()) return;
	new getJSON("backups", "sa=backups&clientid="+clientid, show_backups2);
}
function tabMouseClickBackups(clientid, backupid)
{
	if(g.no_tab_mouse_click){ g.no_tab_mouse_click=false; return; }
	if(!startLoading()) return;
	new getJSON("backups", "sa=files&clientid="+clientid+"&backupid="+backupid+"&path=%2F", show_backups2);
}
function tabMouseClickFiles(clientid, backupid, path, mount)
{
	if(!startLoading()) return;
	new getJSON("backups", "sa=files&clientid="+clientid+"&backupid="+backupid+"&path="+path.replace(/\//g,"%2F")+(mount?"&mount=1":""), show_backups2);
}
function tabMouseClickLinuxImageRestore(clientid, backupid)
{
	if(!startLoading()) return;
	new getJSON("restore_image", "backupid="+backupid, linux_image_restore1);
}
function tabMouseClickFilesDL(clientid, backupid, path)
{
	location.href=getURL("backups", "sa=filesdl&clientid="+clientid+"&backupid="+backupid+"&path="+path.replace(/\//g,"%2F"));
}
function tabMouseClickFilesAccess(clientid, backupid, path)
{
	if(!startLoading()) return;
	new getJSON("backups", "sa=files&clientid="+clientid+"&path="+path.replace(/\//g,"%2F")+"&is_file=false", show_backups2);
}
function tabMouseClickFilesDLAccess(clientid, backupid, path)
{
	if(!startLoading()) return;
	new getJSON("backups", "sa=files&clientid="+clientid+"&path="+path.replace(/\//g,"%2F")+"&is_file=true", show_backups2);
}
function downloadZIP(clientid, backupid, path)
{
	location.href=getURL("backups", "sa=zipdl&clientid="+clientid+"&backupid="+backupid+"&path="+path.replace(/\//g,"%2F"));
}
function shellQuote(str)
{
	return "'"+str.replace(/'/g, "'\\''")+"'";
}

function clientRestoreCommand(client_subname, backupid, path)
{
	var cmd="urbackupclientctl restore-start -b "+backupid;

	var restore_path=path.replace(/^\/+/, "");
	if(restore_path.length>0)
	{
		cmd+=" -d "+shellQuote(restore_path);
	}

	if(client_subname)
	{
		cmd+=" -v "+shellQuote(client_subname);
	}

	return cmd;
}

function restoreFiles(clientid, backupid, path, server_confirms_restore, fn_filter)
{
	if(!startLoading()) return;
	
	if(server_confirms_restore)
	{
		if(!confirm("Are you sure you want to restore the selected files? Existing files will be overwritten. Files created within the selected folder since the backup will be deleted. When in doubt please cancel and run a file backup before proceeding."))
		{
			stopLoading();
			return;
		}
	}
	
	var filter="";
	if(fn_filter)
	{
		filter+="&filter="+encodeURIComponent(fn_filter.replace(/\//g,"%2F"))
	}
	
	g.curr_clientid = clientid;
	g.curr_backupid = backupid;
	g.curr_path = path;
	
	new getJSON("backups", "sa=clientdl&clientid="+clientid+"&backupid="+backupid+"&path="+path.replace(/\//g,"%2F")+filter, restore_callback);
}

function restore_callback(data)
{
	stopLoading();
	if(data.err)
	{
		alert("An error occured when starting restore: " + data.err);
	}
	else if(data.wait_key)
	{
		var ndata=dustRender("backup_restore_wait");
		if(g.data_f!=ndata)
		{
			$("#data_f").empty();
			I('data_f').innerHTML=ndata;
			g.data_f=ndata;
		}
		
		new getJSON("restore_prepare_wait", "wait_key="+data.wait_key, restore_prepare_wait_callback);
	}
}

function restore_prepare_wait_callback(data)
{
	if(!data.wait_key)
	{
		alert("An error occured while waiting for the restore process: "+data.err);
	}
	else
	{
		if(data.completed)
		{
			stopLoading();
			tabMouseClickFiles(g.curr_clientid, g.curr_backupid, g.curr_path);
		}
		else
		{
			new getJSON("restore_prepare_wait", "wait_key="+data.wait_key, restore_prepare_wait_callback);
		}
	}
}
function convert_interval_to_ms(val, unit)
{
	if(unit=="ms") return val;
	else if(unit=="s") return val*1000;
	else if(unit=="m") return val*1000*60;
	else if(unit=="h") return val*1000*60*60;
	else if(unit=="d") return val*1000*60*60*24;
	else if(unit=="M") return val*1000*60*60*24*30;
	else if(unit=="y") return val*1000*60*60*24*365;
}
function convert_interval_from_ms(val, unit)
{
	if(unit=="ms") return val;
	else if(unit=="s") return val/1000;
	else if(unit=="m") return val/(1000*60);
	else if(unit=="h") return val/(1000*60*60);
	else if(unit=="d") return val/(1000*60*60*24);
	else if(unit=="M") return val/(1000*60*60*24*30);
	else if(unit=="y") return val/(1000*60*60*24*365);
}

function build_alert_params(alert_script)
{
	params = deparam(unescapeHTML(g.last_alert_params));
	
	var script_options = "";
	var params_html = "";
	g.alert_params = [];
	
	for(var i=0;i<g.last_alert_scripts.length;++i)
	{
		var script = g.last_alert_scripts[i];
		var selected="";
		if(script.id==alert_script)
		{
			selected=" selected=\"selected\"";
			
			for(var j=0;j<script.params.length;++j)
			{
				var param = script.params[j];
				var val = param.default_value;
				if(typeof params[param.name] !== "undefined")
				{
					val = params[param.name];
				}
				else
				{
					val = unescapeHTML(val);
				}
				var label = param.label;
				if(param.has_translation==1)
				{
					label = trans(label);
					if(typeof label == "undefined")
					{
						label = param.label;
					}
					param.label = label;
				}
				params_html+="<div class=\"form-group\">"+
					"<label class=\"col-sm-4 control-label\" for=\"alert_name_"+escapeHTML(param.name)+"\">"+escapeHTML(label)+"</label>"+
					"<div class=\"col-sm-6\">";
					
				if(param.type=="str" || param.type=="num" || param.type=="int")
				{
					console.log(val);
					params_html+="<input type=\"text\" class=\"form-control\" id=\"alert_name_"+escapeHTML(param.name)+"\" value=\""+escapeHTMLDoubleQuote(val)+"\" onchange=\"update_alert_params()\" onkeyup=\"update_alert_params()\"/>";
				}
				else if(param.type=="choice")
				{
					params_html+="<select class=\"form-control\" id=\"alert_name_"+escapeHTML(param.name)+"\" onchange=\"update_alert_params()\" onkeyup=\"update_alert_params()\">";
					var toks = param.default_value.split("|");
					for(var k=0;k<toks.length;++k)
					{
						if(toks[k]==params[param.name])
						{
							params_html+="<option selected>"+escapeHTML(toks[k])+"</option>";
						}
						else
						{
							params_html+="<option>"+escapeHTML(toks[k])+"</option>";
						}
					}
					params_html+="</select>";
				}
				else if(param.type=="interval")
				{
					var unit="h";
					var toks = val.split("|");
					var val_ms = val;
					if(toks.length>1)
					{
						unit = toks[1];
						val_ms = toks[0];
					}						
					val = convert_interval_from_ms(val_ms, unit);
					params_html+="<div class=\"input-group\"><input type=\"text\" class=\"form-control\" id=\"alert_name_"+escapeHTML(param.name)+"\" value=\""+val+"\" onchange=\"update_alert_params()\" onkeyup=\"update_alert_params()\"/>";
					params_html+="<input type=\"hidden\" class=\"form-control\" id=\"alert_name_"+escapeHTML(param.name)+"_val_ms\" value=\""+escapeHTMLDoubleQuote(val_ms)+"\"/>";
					params_html+="<div class=\"input-group-addon\">";
					var units=["ms", "s", "m", "h", "d", "M", "y"];
					var units_trans=["milliseconds", "seconds", "minutes", "hours", "days", "months", "years"];
					params_html+="<select id=\"alert_name_"+escapeHTML(param.name)+"_interval_unit\" onchange=\"update_alert_unit('"+escapeHTML(param.name)+"')\">";
					for(var k=0;k<units.length;++k)
					{
						var unit_name = trans("interval_"+units_trans[k]);
						if(typeof unit_name === "undefined")
						{
							unit_name = units_trans[k];
						}
						if(units[k]==unit)
						{
							params_html+="<option value=\""+units[k]+"\" selected>"+escapeHTML(unit_name)+"</option>";
						}
						else
						{
							params_html+="<option value=\""+units[k]+"\">"+escapeHTML(unit_name)+"</option>";
						}
					}
					params_html+="</select></div></div>";
				}
				else
				{
					var checked="";
					if(val!="0")
					{
						checked="checked=\"checked\"";
					}
					params_html+="<label><input type=\"checkbox\" class=\"form-control\" id=\"alert_name_"+escapeHTML(param.name)+"\" "+checked+" onchange=\"update_alert_params()\" style=\"width: auto\"/></label>";
				}
				
				params_html+="</div></div>";
					
				g.alert_params.push(param);
			}
		}
		script_options += "<option value=\""+script.id+"\""+selected+">"+escapeHTML(script.name)+"</option>";
	}
	
	return {"options": script_options, "params": params_html};
}
function update_alert_params(nochange)
{
	var p = {};
	for(var i=0;i<g.alert_params.length;++i)
	{
		if(I("alert_name_"+g.alert_params[i].name))
		{
			if(I("alert_name_"+g.alert_params[i].name).type=="checkbox")
			{
				p[g.alert_params[i].name] = I("alert_name_"+g.alert_params[i].name).checked ? "1" : "0";
			}
			else if(I("alert_name_"+g.alert_params[i].name+"_interval_unit"))
			{
				var val = I("alert_name_"+g.alert_params[i].name).value;
				var unit = $("#alert_name_"+g.alert_params[i].name+"_interval_unit").val();
				var val_ms = convert_interval_to_ms(val, unit);
				p[g.alert_params[i].name] = val_ms + "|" + unit;
				I("alert_name_"+g.alert_params[i].name+"_val_ms").value = val_ms;
			}
			else
			{
				p[g.alert_params[i].name] = $("#alert_name_"+g.alert_params[i].name).val();
			}
		}
	}
	g.last_alert_params = $.param(p);
	if(!nochange)
		settingChangeKey("alert_params", $.param(p));
}
function update_alert_unit(name)
{
	var val_ms = I("alert_name_"+name+"_val_ms").value;
	var unit = $("#alert_name_"+name+"_interval_unit").val();
	I("alert_name_"+name).value=convert_interval_from_ms(val_ms, unit);
	update_alert_params();
}
function validate_alert_params()
{
	var p = {};
	for(var i=0;i<g.alert_params.length;++i)
	{
		if(I("alert_name_"+g.alert_params[i].name))
		{
			if(I("alert_name_"+g.alert_params[i].name).type!="checkbox")
			{
				var type = g.alert_params[i].type;
				if(type=="int" || type=="interval")
				{
					if(!validate_text_int(["alert_name_"+g.alert_params[i].name], [g.alert_params[i].label]))
						return false;						
				}
				else if(type=="num")
				{
					if(!validate_text_float(["alert_name_"+g.alert_params[i].name], [g.alert_params[i].label]))
						return false;
				}
			}
		}
	}
	
	return true;
}
function show_settings1()
{
	if(!startLoading()) return;
	clearTimeout(g.refresh_timeout);
	g.refresh_timeout=-1;
	new getJSON("settings", "", show_settings2);
	
	g.main_nav_pos=1;
	g.settings_nav_pos=-1;
	build_main_nav();
	I('nav_pos').innerHTML="";
}
function getVal(val)
{
	if(typeof val.use=="undefined")
	{
		if(typeof val.value!="undefined")
			return val.value;

		if(typeof val!="object")
			return val;
		
		return "";
	}

	if(val.use==1)
	{
		return val.value_group;
	}
	else if(val.use==2)
	{
		return val.value;
	}
	else if(val.use==4)
	{
		return val.value_client;
	}
	else
	{
		return val.value;
	}
}
function getCurrentSettings(settings)
{
	var new_settings = {};
	for (var key in settings)
	{
		if (!settings.hasOwnProperty(key))
		{
			continue;
		}

		if(key=="alert_scripts")
		{
			new_settings[key]=settings[key];
			continue;	
		}

		var val = getVal(settings[key]);

		if(typeof val == "boolean")
		{
			val = getCheckboxValue(val);
		}

		new_settings[key]=val;
	}
	return new_settings;
}
function unescapeCurrentSettings(settings)
{
	for (var key in settings) {
		if (!settings.hasOwnProperty(key)) {
			continue;
		}

		var setting = settings[key];

		if(typeof setting!="object")
			continue;

		if(typeof setting.value == "string")
			setting.value = unescapeHTML(setting.value);
		if(typeof setting.value_client == "string")
			setting.value_client = unescapeHTML(setting.value_client);
		if(typeof setting.value_group == "string")
			setting.value_group = unescapeHTML(setting.value_group);
	}
}
function settingSwitchReset(key)
{
	var use = g.curr_settings[key].use;
	if(use==1)
		use=2;
	else if(use==2)
		use=4;
	else if(use==4)
		use=3;
	else if(use==3)
		use=1;

	if( (g.curr_settings_type==0 || g.curr_settings_type==1) && use!=1 && use!=2)
		use=1;

	g.curr_settings[key].use=use;

	for(var i=0;i<g.settings_list.length;++i)
	{
		var lkey = g.settings_list[i];
		if(lkey=="internet_authkey")
			continue;

		var lval = g.curr_settings[lkey];
	
		if(typeof lval=="undefined")
			continue;
		
		if(typeof lval.use=="undefined")
			continue

		luse = fixupUse(lkey, use);
		
		if(luse==1)
		{
			if(typeof g.curr_settings[lkey].orig_html!="undefined")
			{
				I(lkey+"_div").innerHTML = lval.orig_html;
			}
		}

		if(luse==2 &&
			typeof lval.value == "undefined")
		{
			lval.value = getVal(g.curr_settings[lkey])
		}

		lval.use = luse;
	}

	renderSettingSwitchAll();
}
function fixupUse(key, use)
{
	if($.inArray(key, g.client_settings_list)==-1
		&& use==4 && $.inArray(key, g.mergable_settings_list)!=-1)
		use=3;
	else if($.inArray(key, g.client_settings_list)==-1
		&& use>2)
		use=1;
	if($.inArray(key, g.mergable_settings_list)==-1
		&& (use==3 || use>4))
		use=1;

	if( (g.curr_settings_type==0 || g.curr_settings_type==1) && use!=1 && use!=2)
		use=1;

	return use;
}
function settingSwitch()
{
	var key = $(this).attr("id");

	if(key.indexOf("_btn")==key.length-4)
	{
		key = key.substr(0, key.length-4);
	}

	if(key=="backup_window")
		key="backup_window_incr_file";

	if(key=="reset")
	{
		settingSwitchReset(key);
		return;
	}

	var use = g.curr_settings[key].use;

	if(use==1)
		use=2;
	else if(use==2)
		use=4;
	else if(use==4)
		use=3;
	else
	{
		if(typeof g.curr_settings[key].orig_html!="undefined")
		{
			I(key+"_div").innerHTML = g.curr_settings[key].orig_html;
		}
		use=1;
	}

	use = fixupUse(key, use);

	if(use==2 &&
		typeof g.curr_settings[key].value == "undefined")
	{
		g.curr_settings[key].value = getVal(g.curr_settings[key])
	}

	g.curr_settings[key].use=use;

	renderSettingSwitch(key);

	if(!I(key+"_group"))
	{
		var val = getVal(g.curr_settings[key]);

		if(typeof val == "boolean")
		{
			I(key).checked = val;
		}
		else
		{
			if(key=="archive")
			{
				renderArchiveSettings(g.curr_settings_type==0 || g.curr_settings_type == 1);
			}
			else if(key=="alert_params")
			{
				g.last_alert_params = val;
				updateAlertScriptParams();
			}
			else
			{
				I(key).value = renderSettingValue(key, val);
			}

			if(key=="alert_script")
			{
				updateAlertScriptParams();
			}

			if(I(key+"_disable"))
			{
				I(key+"_disable").checked=false;
				settingsCheckboxHandle(key);
			}
		}
	}
	else
	{
		I(key).value = g.curr_settings[key].value;

		if(typeof g.curr_settings[key].value_client != "undefined")
			I(key+"_client").value = g.curr_settings[key].value_client;
			
		I(key+"_group").value = g.curr_settings[key].value_group;
	}
}
function renderSettingValue(key, val)
{
	if(key=="update_freq_incr") return multiplyTimeSpan(val, 1/(60.0*60.0));
	if(key=="update_freq_full") return multiplyTimeSpan(val, 1/(60.0*60.0*24.0));
	if(key=="update_freq_image_incr") return multiplyTimeSpan(val, 1/(60.0*60.0*24.0));
	if(key=="update_freq_image_full") return multiplyTimeSpan(val, 1/(60.0*60.0*24.0));
	if(key=="startup_backup_delay") return val/60;
	if(key=="local_speed" || key=="internet_speed"
		|| key=="global_local_speed" || key=="global_internet_speed")
	{
		if(val=="0" || val=="-1") return "-";
		var mult;
		if(key=="local_speed") mult=(1024*1024)/8;
		if(key=="internet_speed") mult=(1024)/8;
		if(key=="global_local_speed") mult=(1024*1024)/8;
		if(key=="global_internet_speed") mult=(1024)/8;
		return multiplyTimeSpan(val, 1/mult, true);
	}

	if(key=="file_hash_collect_cachesize") return val/1024;
	if(key=="update_stats_cachesize") return val/1024;
	if(key=="internet_file_dataplan_limit") return val/(1024*1024);
	if(key=="internet_image_dataplan_limit") return val/(1024*1024);
	
	return val;
}
function settingChangeKey(key)
{
	if(key=="backup_window")
		key="backup_window_incr_file";

	var use = g.curr_settings[key].use;

	if(use==1 || use==4)
	{
		use=2;
		g.curr_settings[key].use = use;
		renderSettingSwitch(key);
	}

	if(typeof use=="undefined"
		|| (use&2)>0)
	{
		if(typeof use=="undefined")
		{
			g.curr_settings[key] = {use: 2, value: g.curr_settings[key]};
		}

		if(key=="alert_params")
		{
			g.curr_settings[key].value = g.last_alert_params;
		}
		else if($("#"+key).attr("type")=="checkbox")
		{
			g.curr_settings[key].value=I(key).checked ? "true" : "false";
		}
		else
		{
			g.curr_settings[key].value = getParValue(key, I(key).value);
		}
		
		if(I(key+"_disable")
			&& I(key+"_disable").checked)
		{
			g.curr_settings[key].value = makeTimeSpanNegative(g.curr_settings[key].value);
		}
	}
}
function settingChange(p_key)
{
	key = $(this).attr("id");
	
	settingChangeKey(key);
}

function getResetVal(settings)
{
	var use = 0;
	for (var key in settings) {
		if (!settings.hasOwnProperty(key)) {
			continue;
		}

		var setting = settings[key];

		if(typeof setting!="object")
			continue;

		use |= setting.use;
	}

	if(use!=1 && use!=2 && use!=4)
		use = 1;

	return {"use": use,
		value: "",
		value_client: "",
		value_group: ""};
}

function renderSettingSwitch(key)
{
	var val;
	if(key=="reset")
	{
		if(typeof g.curr_settings["reset"] === "undefined")
		{
			val = getResetVal(g.curr_settings);
			g.curr_settings["reset"] = val;
		}
		else
		{
			val = g.curr_settings[key];
		}
	}
	else if(key=="backup_window")
	{
		val = g.curr_settings["backup_window_incr_file"];
	}
	else
	{
		val = g.curr_settings[key];
	}

	if(typeof val=="undefined")
		return;
		
	if(typeof val.use=="undefined")
	{
		$("#"+key).change(settingChange);
		$("#"+key).keyup(settingChange);
		return;
	}

	if(I(key+"_sw"))
	{
		if(val.use==1)
		{
			I(key+"_sw").innerHTML = '<button type="button" class="btn btn-default" title="Using setting from group" id="'+key+"_btn"+'">'+
						'<span class="glyphicon glyphicon-lock" aria-hidden="true"></span>&nbsp;'+
						'</button>';
		}
		else if(val.use==2)
		{
			I(key+"_sw").innerHTML = '<button type="button" class="btn btn-default" title="Using setting configured here" id="'+key+"_btn"+'">'+
						'<span class="glyphicon glyphicon-home" aria-hidden="true"></span>&nbsp;'+
						'</button>';
		}
		else if(val.use==4)
		{
			I(key+"_sw").innerHTML = '<button type="button" class="btn btn-default" title="Using setting configured on client" id="'+key+"_btn"+'">'+
						'<span class="glyphicon glyphicon-road" aria-hidden="true"></span>&nbsp;'+
						'</button>';
		}
		else
		{
			I(key+"_sw").innerHTML = '<button type="button" class="btn btn-default" title="Using combination of setting sources" id="'+key+"_btn"+'">'+
						'<span class="glyphicon glyphicon-duplicate" aria-hidden="true"></span>&nbsp;'+
						'</button>';
			renderMergeSetting(key);
		}
	}

	if(I(key+"_btn"))
		$("#"+key+"_btn").click(settingSwitch);
	
	$("#"+key).change(settingChange);
	$("#"+key).keyup(settingChange);
}
function mergeSettingSwitch()
{
	var key = $(this).attr("id");

	var idx = key.indexOf("_check_");
	key = key.substr(0, idx);
	
	if(!$(this).checked)
	{
		var ids = [key+"_check_group",
					key+"_check_home",
					key+"_check_client"];

		var num_checked=0;

		for(var i=0;i<ids.length;++i)
		{
			if(I(ids[i]) && I(ids[i]).checked)
				num_checked+=1;
		}

		if(num_checked==1)
		{
			for(var i=0;i<ids.length;++i)
			{
				if(!I(ids[i]).checked
					&& I(ids[i]).checked
					&& ids[i]!=$(this).attr("id"))
				{
					$("#"+ids[i]).prop("checked", true).change();
				}
			}
		}
	}

	mergeSettingUpdateUse(key);
}
function mergeSettingUpdateUse(key)
{
	var use=0;
	if(I(key+"_check_group").checked)
	{
		use=use|1;
	}
	if(I(key+"_check_home").checked)
	{
		use=use|2;
	}
	if(I(key+"_check_client") &&
		I(key+"_check_client").checked)
	{
		use=use|4;
	}
	g.curr_settings[key].use=use;
}
function renderMergeSetting(key)
{
	if(key=="archive" || key=="reset")
		return;

	var val = g.curr_settings[key];

	var c='<div class="input-group">';
	c+='<input type="text" class="form-control" id="'+key+'_group" value="'+escapeHTMLDoubleQuote(val.value_group)+'" disabled="disabled"/>';
	c+='<div class="checkbox input-group-addon"><input class="input-group-addon" type="checkbox" id="'+key+'_check_group" checked data-toggle="toggle" data-size="mini" data-on="<span class=\'move_left glyphicon glyphicon-lock\'></span> Group" data-off="<span class=\'glyphicon glyphicon-remove\'></span> Group"></input></div>';
	c+='</div>';

	c+='<div class="input-group">';
	c+='<input type="text" class="form-control" id="'+key+'" value="'+escapeHTMLDoubleQuote(val.value)+'"/>';
	c+='<div class="checkbox input-group-addon"><input class="input-group-addon" type="checkbox" id="'+key+'_check_home" checked data-toggle="toggle" data-size="mini" data-on="<span class=\'glyphicon glyphicon-home move_left\'></span> Here" data-off="<span class=\'glyphicon glyphicon-remove\'></span> Here"></input></div>';
	c+='</div>';

	if(typeof val.value_client != "undefined")
	{
		c+='<div class="input-group">';
		c+='<input type="text" class="form-control" id="'+key+'_client" value="'+escapeHTMLDoubleQuote(val.value_client)+'" disabled="disabled"/>';
		c+='<div class="checkbox input-group-addon"><input class="input-group-addon" type="checkbox" id="'+key+'_check_client" checked data-toggle="toggle" data-size="mini" data-on="<span class=\'glyphicon glyphicon-road move_left\'></span> Client" data-off="<span class=\'glyphicon glyphicon-remove\'></span> Client"></input></div>';
		c+='</div>';
	}
	/*
	c+='<div class="input-group">';
	c+='<input type="checkbox" id="'+key+'_check_home" checked data-toggle="toggle" data-on="<i class=\'glyphicon glyphicon-home\'></i> Here" data-off="<i class=\'glyphicon glyphicon-remove\'></i> Ignore"></input>';
	c+='<input type="text" class="form-control" id="exclude_files" value="'+escapeHTMLDoubleQuote(val.value_group)+'"/>';
	c+='</div>';

	c+='<div class="input-group">';
	c+='<input type="checkbox" id="'+key+'_check_client" checked data-toggle="toggle" data-on="<i class=\'glyphicon glyphicon-home\'></i> Client" data-off="<i class=\'glyphicon glyphicon-remove\'></i> Ignore"></input>';
	c+='<input type="text" class="form-control" id="exclude_files" value="'+escapeHTMLDoubleQuote(val.value_group)+'" disabled="disabled"/>';
	c+='</div>';*/

	/*var c='<div class="col-sm-6">'+
	'<div class="input-group">'+
	'	<input type="text" class="form-control" id="exclude_files" value="{exclude_files|s}"/>'+
	'	<div class="input-group-addon"><a href="help.htm#exclude_files" target="_blank">?</a></div>'+
	'</div>'+
	'</div>';*/

	g.curr_settings[key].orig_html=I(key+"_div").innerHTML;
	I(key+"_div").innerHTML=c;

	renderMergeSettingSwitch(key);

	$("#"+key+"_check_group").change(mergeSettingSwitch);
	$("#"+key+"_check_home").change(mergeSettingSwitch);
	if(typeof val.value_client != "undefined")
	{
		$("#"+key+"_check_client").change(mergeSettingSwitch);
	}

	$("#"+key+"_check_group").bootstrapToggle();
	$("#"+key+"_check_home").bootstrapToggle();
	if(typeof val.value_client != "undefined")
	{
		$("#"+key+"_check_client").bootstrapToggle();
	}
}
function renderMergeSettingSwitch(key)
{
	var val = g.curr_settings[key];

	var use = val.use;

	if(use&1)
	{
		I(key+"_check_group").checked=true;
	}
	else
	{
		I(key+"_check_group").checked=false;
	}

	if(use&2)
	{
		I(key+"_check_home").checked=true;
	}
	else
	{
		I(key+"_check_home").checked=false;
	}

	if(I(key+"_check_client"))
	{
		if(use&4)
		{
			I(key+"_check_client").checked=true;
		}
		else
		{
			I(key+"_check_client").checked=false;
		}
	}
}
function renderSettingSwitchAll()
{
	for(var i=0;i<g.settings_list.length;++i)
	{
		renderSettingSwitch(g.settings_list[i]);
	}

	if(I("backup_window_sw"))
	{
		renderSettingSwitch("backup_window");
	}

	if(I("reset_sw"))
	{
		renderSettingSwitch("reset");
	}
}
function show_settings2(data)
{
	var go_to_change_pw=false;
	stopLoading();
	if(data.navitems)
	{
		var n="";
		var nav=data.navitems;
		var idx=0;
		g.user_nav_pos_offset=0;
		g.group_nav_pos_offset=0;
		g.mail_nav_pos_offset=0;
		g.ldap_nav_pos_offset=0;
		n+="<ul class=\"nav nav-tabs\" role=\"tablist\">";
		if(nav.general)
		{
			if(g.settings_nav_pos==-1) g.settings_nav_pos=0;
			
			if(g.settings_nav_pos==idx)
			{
				n+="<li class=\"active\"><a href=\"javascript: generalSettings()\">"+trans("general_settings")+"</a></li>";
			}
			else
			{
				n+="<li><a href=\"javascript: generalSettings()\">"+trans("general_settings")+"</a></li>";
			}
			
			++idx;
			++g.user_nav_pos_offset;
			++g.group_nav_pos_offset;
			++g.mail_nav_pos_offset;
			++g.ldap_nav_pos_offset;
			++g.internet_nav_pos_offset;
		}
		if(nav.mail)
		{
			if(g.settings_nav_pos==-1) g.settings_nav_pos=0;
			
			if(g.settings_nav_pos==idx)
			{
				n+="<li class=\"active\"><a href=\"javascript: mailSettings()\">"+trans("mail_settings")+"</a></li>";
			}
			else
			{
				n+="<li><a href=\"javascript: mailSettings()\">"+trans("mail_settings")+"</a></li>";
			}

			++idx;
			++g.user_nav_pos_offset;
			++g.group_nav_pos_offset;
			++g.ldap_nav_pos_offset;
			++g.internet_nav_pos_offset;
		}
		if(nav.ldap)
		{
			if(g.settings_nav_pos==-1) g.settings_nav_pos=0;
			
			if(g.settings_nav_pos==idx)
			{
				n+="<li class=\"active\"><a href=\"javascript: ldapSettings()\">"+trans("ldap_settings")+"</a></li>";
			}
			else
			{
				n+="<li><a href=\"javascript: ldapSettings()\">"+trans("ldap_settings")+"</a></li>";
			}

			++idx;
			++g.user_nav_pos_offset;
			++g.group_nav_pos_offset;
			++g.internet_nav_pos_offset;
		}
		if(nav.users)
		{
			if(g.settings_nav_pos==-1) g.settings_nav_pos=0;
			
			if(g.settings_nav_pos==idx)
			{
				n+="<li class=\"active\"><a href=\"javascript: userSettings()\">"+trans("users")+"</a></li>";
			}
			else
			{
				n+="<li><a href=\"javascript: userSettings()\">"+trans("users")+"</a></li>";
			}

			++idx;
			++g.user_nav_pos_offset;
			++g.group_nav_pos_offset;
		}
		else
		{
			if(g.settings_nav_pos==-1)
			{
				if(nav.clients && nav.clients.length>0)
				{
					g.settings_nav_pos=1;
				}
				else
				{
					g.settings_nav_pos=0;
					go_to_change_pw=true;
				}
			}
			
			if(g.settings_nav_pos==idx)
			{
				n+="<li id=\"change_pw_el\" class=\"active\"><a href=\"javascript: changePW(this)\">"+trans("change_pw")+"</a></li>";
			}
			else
			{
				n+="<li id=\"change_pw_el\"><a href=\"javascript: changePW(this)\">"+trans("change_pw")+"</a></li>";
			}

			++idx;
			++g.user_nav_pos_offset;
			++g.group_nav_pos_offset;
		}
		if(nav.clients)
		{
			if(g.settings_nav_pos==-1) g.settings_nav_pos=0;
			
			g.settings_clients=nav.clients;
			
			if(nav.clients.length>1)
			{
				n+="<span style=\"width: 10px\">&nbsp;</span>";
				n+="<select id=\"clientpicker\" class=\"selectpicker\" data-live-search=\"true\" data-container=\"body\" title=\""+trans("clients")+"\">";
				var groupid=-1;
				for(var i=0;i<nav.clients.length;++i)
				{		
					if(nav.clients[i].group!=groupid)
					{
						if(groupid!=-1)
						{
							n+="</optgroup>";
						}
						groupid = nav.clients[i].group;
						var groupname = nav.clients[i].groupname;
						if(groupid==0)
						{
							groupname = trans("default_group");
						}
						n+="<optgroup label=\""+groupname+"\">";
					}
					var selected = "";
					if(data.sa && data.sa=="clientsettings")
					{
						if( data.settings.clientid
							&& data.settings.clientid==nav.clients[i].id)
						{
							selected = "selected=\"selected\"";
						}
					}
					else if(g.settings_nav_pos==idx)
					{
						selected = "selected=\"selected\"";
					}
					
					var override="";
					if(nav.clients[i].override)
					{
						override="*";
					}
					
					n+="<option value=\""+nav.clients[i].id + ";" + idx + "\" "+selected+">" + nav.clients[i].name + override + "</option>";
					++idx;
					++g.group_nav_pos_offset;
				}
				if(groupid!=-1)
				{
					n+="</optgroup>";
				}
				n+="</select>";
			}
			else if(nav.clients.length>0)
			{
				if(g.settings_nav_pos==idx)
				{
					n+="<li id=\"client_settings_el\" class=\"active\"><a href=\"javascript: clientSettings("+nav.clients[0].id+", "+idx+");\">"+trans("client_settings")+"</a></li>";
				}
				else
				{
					n+="<li id=\"client_settings_el\"><a href=\"javascript: clientSettings("+nav.clients[0].id+", "+idx+");\">"+trans("client_settings")+"</a></li>";
				}
				++idx;
				++g.group_nav_pos_offset;
			}
		}
		if(nav.groups
			&& (nav.groups.length>1
			   || data.added_group) )
		{
			if(g.settings_nav_pos==-1) g.settings_nav_pos=0;
			
			if(data.added_group)
			{
				nav.groups.push(data.added_group);
			}
			
			g.settings_groups = nav.groups;
			
			n+="<span style=\"width: 10px\">&nbsp;</span>";
			n+="<select style=\"margin-left: 10px\" id=\"grouppicker\" class=\"selectpicker\" data-live-search=\"true\" data-container=\"body\" title=\""+trans("filter_group")+"\">";
			for(var i=0;i<nav.groups.length;++i)
			{		
				var selected = "";
				if(g.settings_nav_pos==idx)
				{
					selected = "selected=\"selected\"";
				}
				if(nav.groups[i].id==0)
				{
					nav.groups[i].name = trans("default_group");
					continue;
				}
				n+="<option value=\""+nav.groups[i].id + ";" + idx + "\" "+selected+">" + nav.groups[i].name + "</option>";
				++idx;
			}
			n+="</select>";
		}
		if(nav.groupmod)
		{
			if(data.sa && data.sa=="clientsettings"
				&& nav.groups && nav.groups.length>1)
			{
				data.settings.groupmod=true;
			}
			n+="<a style=\"margin-left: 10px\" class=\"btn btn-default\" href=\"javascript: addNewGroup1();\"><span class=\"glyphicon glyphicon-plus\" aria-hidden=\"true\"></span> "+trans("add_new_group")+"</a>";
		}		
		I('nav_pos').innerHTML=n;
		
		$("#clientpicker").change(function() {
			var vals = I("clientpicker")[I("clientpicker").selectedIndex].value.split(";");
			if(vals[0]=="n")
			{
				return;
			}
			clientSettings(vals[0], vals[1]);
		});
		
		$('#clientpicker').selectpicker({
		  style: 'btn',
		});
		
		if(I('grouppicker'))
		{
			$("#grouppicker").change(function() {
				var vals = I("grouppicker")[I("grouppicker").selectedIndex].value.split(";");
				if(vals[0]=="n")
				{
					return;
				}
				groupSettings(vals[0], vals[1]);
			});
			
			$('#grouppicker').selectpicker({
			  style: 'btn',
			});
		}
	}
	
	var ndata="";
	var group_membership_selectpicker=false;
	var tabber_set_idx=false;
	var is_group=false;
	if(data.sa)
	{
		if(data.sa=="general")
		{
			g.curr_settings = data.settings;
			data.settings = getCurrentSettings(data.settings);
			data.settings.backup_dirs_optional=getCheckboxValue(data.settings.backup_dirs_optional);
			var internet_server = unescapeHTML(data.settings.internet_server);
			if(internet_server.indexOf("ws://")!=0 &&
				internet_server.indexOf("wss://")!=0 &&
				internet_server.indexOf("urbackup://")!=0 )
			{
				if(data.settings.internet_server_port==55415)
				{
					internet_server = "urbackup://" + internet_server;
				}
				else
				{
					internet_server = "urbackup://" + internet_server + ":" + data.settings.internet_server_port;
				}
			}

			data.settings.internet_server = internet_server;
			
			var transfer_mode_params1=["raw", "hashed"];
			var transfer_mode_params2=["raw", "hashed", "blockhash"];
			
			data.settings=addSelectSelected(transfer_mode_params1, "local_full_file_transfer_mode", data.settings);
			data.settings=addSelectSelected(transfer_mode_params1, "internet_full_file_transfer_mode", data.settings);
			data.settings=addSelectSelected(transfer_mode_params2, "local_incr_file_transfer_mode", data.settings);
			data.settings=addSelectSelected(transfer_mode_params2, "internet_incr_file_transfer_mode", data.settings);
			data.settings=addSelectSelected(transfer_mode_params1, "local_image_transfer_mode", data.settings);
			data.settings=addSelectSelected(transfer_mode_params1, "internet_image_transfer_mode", data.settings);
			
			var incr_image_style_params=["to-full", "to-last"];
			data.settings=addSelectSelected(incr_image_style_params, "local_incr_image_style", data.settings);
			data.settings=addSelectSelected(incr_image_style_params, "internet_incr_image_style", data.settings);
			
			var full_image_style_params=["full", "synthetic"];
			data.settings=addSelectSelected(full_image_style_params, "local_full_image_style", data.settings);
			data.settings=addSelectSelected(full_image_style_params, "internet_full_image_style", data.settings);
			
			var image_file_format_params = ["vhdz", "vhd", "vhdxz", "vhdx"];
			if(data.cowraw_available)
			{
				data.settings.cowraw_available=true;
				image_file_format_params.push("cowraw");
			}
			data.settings=addSelectSelected(image_file_format_params, "image_file_format", data.settings);
			
			data.settings.update_freq_incr=multiplyTimeSpan(data.settings.update_freq_incr, 1/(60.0*60.0));
			data.settings.update_freq_full=multiplyTimeSpan(data.settings.update_freq_full, 1/(60.0*60.0*24.0));
			data.settings.update_freq_image_incr=multiplyTimeSpan(data.settings.update_freq_image_incr, 1/(60.0*60.0*24.0));
			data.settings.update_freq_image_full=multiplyTimeSpan(data.settings.update_freq_image_full, 1/(60.0*60.0*24.0));
			data.settings.startup_backup_delay/=60;
			
			if(data.settings.local_speed=="0" || data.settings.local_speed=="-1") data.settings.local_speed="-";
			else data.settings.local_speed=multiplyTimeSpan(data.settings.local_speed, 1/((1024*1024)/8), true);
			if(data.settings.internet_speed=="0" || data.settings.internet_speed=="-1") data.settings.internet_speed="-";
			else data.settings.internet_speed=multiplyTimeSpan(data.settings.internet_speed, 1/(1024/8), true);
			
			if(data.settings.global_local_speed=="0" || data.settings.global_local_speed=="-1") data.settings.global_local_speed="-";
			else data.settings.global_local_speed=multiplyTimeSpan(data.settings.global_local_speed, 1/((1024*1024)/8), true);
			if(data.settings.global_internet_speed=="0" || data.settings.global_internet_speed=="-1") data.settings.global_internet_speed="-";
			else data.settings.global_internet_speed=multiplyTimeSpan(data.settings.global_internet_speed, 1/(1024/8), true);
			
			data.settings.file_hash_collect_cachesize/=1024;
			data.settings.update_stats_cachesize/=1024;
			
			data.settings.internet_file_dataplan_limit/=1024*1024;
			data.settings.internet_image_dataplan_limit/=1024*1024;
		
			data.settings.no_compname_start="<!--";
			data.settings.no_compname_end="-->";
			
			data.settings.global_settings_start="";
			data.settings.global_settings_end="";
			
			data.settings.main_client = true;
			data.settings.global_settings=true;
			data.settings.archive_global=true;
			g.curr_settings_type = 0;
			
			data.settings.client_plural="s";
			
			data.settings.ONLY_WIN32_BEGIN=unescapeHTML(data.settings.ONLY_WIN32_BEGIN);
			data.settings.ONLY_WIN32_END=unescapeHTML(data.settings.ONLY_WIN32_END);
			
			if(nav.internet)
			{
				data.settings.internet_settings_start="";
				data.settings.internet_settings_end="";
				data.settings.no_compname_start_inet=data.settings.no_compname_start;
				data.settings.no_compname_end_inet=data.settings.no_compname_end;
			}
			else
			{
				data.settings.internet_settings_start="<!--";
				data.settings.internet_settings_end="-->";
				data.settings.no_compname_start_inet="";
				data.settings.no_compname_end_inet="";
			}
			
			g.last_alert_params = data.settings.alert_params;
			g.last_alert_scripts = data.settings.alert_scripts;
			aparams = build_alert_params(data.settings.alert_script);
			data.settings.alert_scripts = aparams.options;
			data.settings.mod_alert_params = aparams.params;
			data.settings.vss_select_components = unescapeHTML(data.settings.vss_select_components);
			
			data.settings.client_settings=false;
			data.settings.internet_server_url_placeholder = getServerUrlPlaceholder();
			
			data.settings.settings_inv=dustRender("settings_inv_row", data.settings);
			ndata+=dustRender("settings_general", data.settings);
			
			if(data.saved_ok)
			{
				ndata+=dustRender("settings_save_ok");
				tabber_set_idx=true;
			}
		}
		else if(data.sa=="clientsettings")
		{
			is_group = typeof data.settings.groupid === "undefined" ? false : true;

			g.curr_settings = data.settings;
			data.settings = getCurrentSettings(data.settings);
			data.settings.backup_dirs_optional=getCheckboxValue(data.settings.backup_dirs_optional);
					
			var transfer_mode_params1=["raw", "hashed"];
			var transfer_mode_params2=["raw", "hashed", "blockhash"];
			
			data.settings=addSelectSelected(transfer_mode_params1, "local_full_file_transfer_mode", data.settings);
			data.settings=addSelectSelected(transfer_mode_params1, "internet_full_file_transfer_mode", data.settings);
			data.settings=addSelectSelected(transfer_mode_params2, "local_incr_file_transfer_mode", data.settings);
			data.settings=addSelectSelected(transfer_mode_params2, "internet_incr_file_transfer_mode", data.settings);
			data.settings=addSelectSelected(transfer_mode_params1, "local_image_transfer_mode", data.settings);
			data.settings=addSelectSelected(transfer_mode_params1, "internet_image_transfer_mode", data.settings);
			
			var image_file_format_params = ["vhdz", "vhd", "vhdxz", "vhdx"];
			if(data.cowraw_available)
			{
				data.settings.cowraw_available=true;
				image_file_format_params.push("cowraw");
			}
			data.settings=addSelectSelected(image_file_format_params, "image_file_format", data.settings);
			
			var incr_image_style_params=["to-full", "to-last"];
			data.settings=addSelectSelected(incr_image_style_params, "local_incr_image_style", data.settings);
			data.settings=addSelectSelected(incr_image_style_params, "internet_incr_image_style", data.settings);
			
			var full_image_style_params=["full", "synthetic"];
			data.settings=addSelectSelected(full_image_style_params, "local_full_image_style", data.settings);
			data.settings=addSelectSelected(full_image_style_params, "internet_full_image_style", data.settings);
			
			data.settings.update_freq_incr=multiplyTimeSpan(data.settings.update_freq_incr, 1/(60.0*60.0));
			data.settings.update_freq_full=multiplyTimeSpan(data.settings.update_freq_full, 1/(60.0*60.0*24.0));
			data.settings.update_freq_image_incr=multiplyTimeSpan(data.settings.update_freq_image_incr, 1/(60.0*60.0*24.0));
			data.settings.update_freq_image_full=multiplyTimeSpan(data.settings.update_freq_image_full, 1/(60.0*60.0*24.0));
			data.settings.startup_backup_delay/=60;
			
			if(data.settings.local_speed=="0" || data.settings.local_speed=="-1") data.settings.local_speed="-";
			else data.settings.local_speed=multiplyTimeSpan(data.settings.local_speed, 1/((1024*1024)/8), true);
			if(data.settings.internet_speed=="0" || data.settings.internet_speed=="-1") data.settings.internet_speed="-";
			else data.settings.internet_speed=multiplyTimeSpan(data.settings.internet_speed, 1/(1024/8), true);
			
			data.settings.file_hash_collect_cachesize/=1024;
			
			data.settings.internet_file_dataplan_limit/=1024*1024;
			data.settings.internet_image_dataplan_limit/=1024*1024;
			
			if(is_group)
			{
				data.settings.no_compname_start="<!--";
				data.settings.no_compname_end="-->";
				data.settings.archive_global=true;
			}
			else
			{
				data.settings.no_compname_start="";
				data.settings.no_compname_end="";
				data.settings.with_authkey=true;
			}
			data.settings.global_settings_start="<!--";
			data.settings.global_settings_end="-->";
			
			if(nav.internet)
			{
				data.settings.internet_settings_start="";
				data.settings.internet_settings_end="";
				data.settings.global_settings_start_inet=data.settings.global_settings_start;
			}
			else
			{
				data.settings.internet_settings_start="<!--";
				data.settings.internet_settings_end="-->";
				data.settings.global_settings_start_inet="";
			}
			
			if(is_group)
			{
				data.settings.client_settings=false;
				
				if(data.settings.groupid==0)
				{
					data.settings.groupname = trans("default_group");
				}
				
				g.settings_current_groupid = data.settings.groupid;
				
				data.settings.groups = [];
				
				for(var i=0;i<data.navitems.groups.length;++i)
				{
					if(data.navitems.groups[i].id!=data.settings.groupid)
					{
						data.settings.groups.push(data.navitems.groups[i]);
					}
				}
				
				g.settings_group_changes=[];
				
				data.settings.main_client = true;
				g.curr_settings_type = 1;
			}
			else
			{
				data.settings.client_settings=true;
				data.settings.groups = data.navitems.groups;
				g.curr_settings_type = 2;
			}
			
			g.last_alert_params = data.settings.alert_params;
			g.last_alert_scripts = data.settings.alert_scripts;
			aparams = build_alert_params(data.settings.alert_script);
			data.settings.alert_scripts = aparams.options;
			data.settings.mod_alert_params = aparams.params;
			data.settings.vss_select_components = unescapeHTML(data.settings.vss_select_components);
			
			group_membership_selectpicker=true;
			data.settings.internet_server_url_placeholder = getServerUrlPlaceholder();
						
			data.settings.settings_inv=dustRender("settings_inv_row", data.settings);
			ndata+=dustRender(is_group ? "settings_group" : "settings_user", data.settings);
			
			if(data.saved_ok)
			{
				ndata+=dustRender("settings_save_ok");
				tabber_set_idx=true
			}
			else if(data.saved_part)
			{
				tabber_set_idx=true;
			}
		}
		else if(data.sa=="mail")
		{
			if(data.settings.mail_ssl_only=="true") data.settings.mail_ssl_only="checked=\"checked\"";
			else data.settings.mail_ssl_only="";
			if(data.settings.mail_check_certificate=="true") data.settings.mail_check_certificate="checked=\"checked\"";
			else data.settings.mail_check_certificate="";
			if(data.settings.mail_use_smtps=="true") data.settings.mail_use_smtps="checked=\"checked\"";
			else data.settings.mail_use_smtps="";
			
			ndata+=dustRender("settings_mail", data.settings);
			
			if(data.saved_ok)
			{
				ndata+=dustRender("settings_save_ok");
			}
			if(data.mail_test)
			{
				if(data.mail_test=="ok")
				{
					ndata+=dustRender("settings_mail_test_ok");
				}
				else
				{
					ndata+=dustRender("settings_mail_test_failed", {mail_err: data.mail_test});
				}
			}
		}
		else if(data.sa=="ldap")
		{
			data.settings.ldap_login_enabled = getCheckboxValue(data.settings.ldap_login_enabled);
			
			if(data.ldap_test)
			{	
				data.settings.test_login=true;
				if(data.ldap_test=="ok")
				{
					data.settings.test_login_ok=true;
					data.settings.ldap_rights = data.ldap_rights;
				}
				else
				{
					data.settings.test_login_ok=false;
					data.settings.ldap_err = data.ldap_test;
				}				
			}
			else
			{
				data.settings.test_login=false;
			}
			
			ndata+=dustRender("settings_ldap", data.settings);
			
			if(data.saved_ok)
			{
				ndata+=dustRender("settings_save_ok");
			}
		}
		else if(data.sa=="listusers")
		{
			if(data.add_ok)
			{
				ndata+=dustRender("settings_user_add_done", {msg: trans("user_add_done") });
			}
			if(data.removeuser)
			{
				ndata+=dustRender("settings_user_add_done", {msg: trans("user_remove_done") });
			}
			if(data.update_right)
			{
				ndata+=dustRender("settings_user_add_done", {msg: trans("user_update_right_done") });
			}
			if(data.change_ok)
			{
				ndata+=dustRender("settings_user_add_done", {msg: trans("user_pw_change_ok") });
			}
			
			
			if(data.alread_exists)
			{
				alert(trans("user_exists"));
				return;
			}
		
			var rows="";
			if(data.users.length>0)
			{
				var num_users=0;
				var num_admins=0;
				for(var i=0;i<data.users.length;++i)
				{
					var obj=data.users[i];
					var is_admin=false;
					for(var j=0;j<obj.rights.length;++j)
					{
						var right=obj.rights[j];
						if(right.domain=="all" && right.right=="all")
						{
							is_admin=true;
						}
					}
					
					if(!is_admin)
					{
						num_users+=1;
					}
					else
					{
						num_admins+=1;
					}
				}
			
				g.user_rights={};
				for(var i=0;i<data.users.length;++i)
				{
					var obj=data.users[i];
					
					var t_rights=trans("user");
					
					g.user_rights[obj.id]=obj.rights;
					
					for(var j=0;j<obj.rights.length;++j)
					{
						var right=obj.rights[j];
						if(right.domain=="all" && right.right=="all")
						{
							t_rights=trans("admin");
						}
					}
					
					obj.rights=t_rights;
					
					if(t_rights==trans("admin") && num_users>0 && num_admins==1)
					{
						obj.can_change=false;
					}
					else
					{
						obj.can_change=true;
					}
					
					rows+=dustRender("settings_users_start_row", obj);
				}
			}
			else
			{
				rows=dustRender("settings_users_start_row_empty");
			}
			g.num_users=data.users.length;
			ndata+=dustRender("settings_users_start", { rows:rows });
		}
	}
	
	var update_tabber=false;
	if(g.data_f!=ndata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=ndata;
		g.data_f=ndata;
		update_tabber=true;
		if(I('backup_window_incr_file_row'))
		{
			hideBackupWindowDetails();
		}
		
		if(group_membership_selectpicker
			&& I("group_member_selectpicker") )
		{
			if(I("selClient1"))
			{
				groupMembershipMgmtGroupChange();
				groupMembershipMgmtUpdateCurrent();
			}
			else
			{
				for(var i=0;i<data.navitems.groups.length;++i)
				{
					if(data.navitems.groups[i].id==data.settings.memberof)
					{
						I("group_member_selectpicker").selectedIndex = i;
						break;
					}
				}
			}
			
			$('#group_member_selectpicker').selectpicker({});
		}
	}
	
	settingsCheckboxChange();
	
	if(data.sa && data.sa=="change_pw_int")
	{
		changePW();
	}

	if(data.sa && (data.sa=="clientsettings" ||  data.sa=="general" ) )
	{
		unescapeCurrentSettings(g.curr_settings);
		renderSettingSwitchAll();
	}
	
	if(update_tabber && tabber_set_idx)
	{
		$('#settings_tabber a[href="' + g.active_pane_name + '"]').tab('show');
	}
	
	if(update_tabber && data.sa && (data.sa=="clientsettings" || data.sa=="general") )
	{
		g.archive_item_id=0;
		g.curr_archive_items = [];
		renderArchiveSettings(data.sa=="general" || is_group);
	}
	
	$('#settings_tabber').bind('click', function (e) {
        g.active_pane_name = e.target.getAttribute("href");
    });
	
	if(go_to_change_pw)
	{
		changePW();
	}
}
function addedNewGroup(data)
{
	if(data.alread_exists)
	{
		alert(trans("group_already_exists"));
		stopLoading();
		return;
	}
	
	g.settings_nav_pos=g.group_nav_pos_offset;
	
	if(data.navitems.groups)
	{
		g.settings_nav_pos+=data.navitems.groups.length-1;
	}
	
	show_settings2(data);
}
function addNewGroup1()
{
	if(!startLoading()) return;
	var new_group_name = prompt(trans("enter_group_name", ""));
	if(new_group_name!=null
		&& new_group_name.length>0)
	{
		new getJSON("settings", "sa=groupadd&name="+encodeURIComponent(new_group_name), addedNewGroup);
	}
	else
	{
		stopLoading();
	}
}
function groupMembershipMgmtGroupChange()
{
	var groupid = I("group_member_selectpicker")[I("group_member_selectpicker").selectedIndex].id;
	
	var n="";
	
	for(var i=0;i<g.settings_clients.length;++i)
	{
		if(g.settings_clients[i].group == groupid)
		{
			n+="<option id=\""+g.settings_clients[i].id+"\">"+g.settings_clients[i].name+"</option>";
		}
	}
	
	I("selClient1").innerHTML = n;
	
	I("addClientButton1").disabled=true;
}
function groupMembershipMgmtUpdateCurrent()
{
	var groupid = g.settings_current_groupid;
	
	var n="";
	
	for(var i=0;i<g.settings_clients.length;++i)
	{
		if(g.settings_clients[i].group == groupid)
		{
			n+="<option id=\""+g.settings_clients[i].id+"\">"+g.settings_clients[i].name+"</option>";
		}
	}
	
	I("selClient2").innerHTML = n;
	
	I("addClientButton2").disabled=true;
}
function groupMembershipMgmtSelectClient1()
{
	I("addClientButton1").disabled=false;
}
function groupMembershipMgmtSelectClient2()
{
	I("addClientButton2").disabled=false;
}
function selectClientSettings(clientid)
{
	for(var i=0;i<g.settings_clients.length;++i)
	{
		if(g.settings_clients[i].id==clientid)
		{
			clientSettings(clientid, g.user_nav_pos_offset + i);
			return true;
		}
	}
	return false;
}
function deleteSettingsGroup2(data)
{
	if(!data.delete_ok)
	{
		alert(trans("group_delete_failed"));
		stopLoading();
		return;
	}
	
	g.settings_nav_pos=g.group_nav_pos_offset;
	
	show_settings2(data);
}
function deleteSettingsGroup()
{
	if(!startLoading()) return;
	if(confirm(trans("confirm_delete_settings_group")))
	{
		new getJSON("settings", "sa=groupremove&id="+g.settings_current_groupid, deleteSettingsGroup2);
	}
	else
	{
		stopLoading();
	}
}
function dblClickSelectClient1()
{
	var clientid = I("selClient1")[I("selClient1").selectedIndex].id;
	selectClientSettings(clientid);
}
function dblClickSelectClient2()
{
	var clientid = I("selClient2")[I("selClient2").selectedIndex].id;
	selectClientSettings(clientid);
}
function recordChange(clientid, groupid)
{
	for(var i=0;i<g.settings_group_changes.length;++i)
	{
		if(g.settings_group_changes[i].clientid == clientid)
		{
			g.settings_group_changes[i].groupid=groupid;
			return;
		}
	}
	
	g.settings_group_changes.push( { "clientid": clientid,
									      "groupid": groupid } );
}
function changeClientsGroup(selectedClientids, groupid)
{
	for(var j=0;j<selectedClientids.length;++j)
	{
		recordChange(selectedClientids[j], groupid);
	}
	
	for(var i=0;i<g.settings_clients.length;++i)
	{
		for(var j=0;j<selectedClientids.length;++j)
		{
			if(g.settings_clients[i].id == selectedClientids[j])
			{
				g.settings_clients[i].group=groupid;
			}
		}
	}
	
	groupMembershipMgmtGroupChange();
	groupMembershipMgmtUpdateCurrent();
}
function addClientToGroup()
{
	var selectedClientids = [];    
    $("#selClient1 :selected").each(function(){
        selectedClientids.push(this.id); 
    });
	
	changeClientsGroup(selectedClientids, g.settings_current_groupid);
}
function removeClientFromGroup()
{
	var groupid = I("group_member_selectpicker")[I("group_member_selectpicker").selectedIndex].id;
	
	var selectedClientids = [];    
    $("#selClient2 :selected").each(function(){
        selectedClientids.push(this.id); 
    });
	
	changeClientsGroup(selectedClientids, groupid);
}
function settingsCheckboxHandle(cbid)
{
	if(!I(cbid)) return;

	if(I(cbid+'_disable').checked && I(cbid).disabled==false)
	{
		I(cbid).disabled=true;
	}
	else if(!I(cbid+'_disable').checked && I(cbid).disabled==true)
	{
		I(cbid).disabled=false;
	}
	else if(!I(cbid+'_disable').checked && I(cbid).value<0)
	{
		I(cbid).value*=-1;
		I(cbid).disabled=true;
		I(cbid+'_disable').checked=true;
	}
}
function settingsCheckboxChange(key)
{
	if(typeof key!="undefined"
		&& key.indexOf("_disable")!=-1)
	{
		key=key.substr(0, key.indexOf("_disable"));
		
		settingChangeKey(key);
	}

	settingsCheckboxHandle('update_freq_incr');
	settingsCheckboxHandle('update_freq_full');
	settingsCheckboxHandle('update_freq_image_incr');
	settingsCheckboxHandle('update_freq_image_full');
}

g.settings_list=[
"update_freq_incr",
"update_freq_full",
"update_freq_image_full",
"update_freq_image_incr",
"max_file_incr",
"min_file_incr",
"max_file_full",
"min_file_full",
"min_image_incr",
"max_image_incr",
"min_image_full",
"max_image_full",
"allow_overwrite",
"startup_backup_delay",
"backup_window_incr_file",
"backup_window_full_file",
"backup_window_incr_image",
"backup_window_full_image",
"computername",
"exclude_files",
"include_files",
"default_dirs",
"backup_dirs_optional",
"allow_config_paths",
"allow_starting_full_file_backups",
"allow_starting_incr_file_backups",
"allow_starting_full_image_backups",
"allow_starting_incr_image_backups",
"allow_pause",
"allow_log_view",
"allow_tray_exit",
"allow_file_restore",
"allow_component_restore",
"allow_component_config",
"allow_all_clients_restore",
"image_letters",
"internet_authkey",
"internet_speed",
"local_speed",
"internet_image_backups",
"internet_full_file_backups",
"internet_encrypt",
"internet_compress",
"internet_mode_enabled",
"silent_update",
"client_quota",
"virtual_clients",
"end_to_end_file_backup_verification",
"local_full_file_transfer_mode",
"internet_full_file_transfer_mode",
"local_incr_file_transfer_mode",
"internet_incr_file_transfer_mode",
"local_image_transfer_mode",
"internet_image_transfer_mode",
"internet_calculate_filehashes_on_client",
"internet_parallel_file_hashing",
"image_file_format",
"internet_connect_always",
"verify_using_client_hashes",
"internet_readd_file_entries",
"local_incr_image_style",
"local_full_image_style",
"background_backups",
"create_linked_user_views",
"internet_incr_image_style",
"internet_full_image_style",
"max_running_jobs_per_client",
"cbt_volumes",
"cbt_crash_persistent_volumes",
"ignore_disk_errors",
"image_snapshot_groups",
"file_snapshot_groups",
"vss_select_components",
"internet_file_dataplan_limit",
"internet_image_dataplan_limit",
"update_dataplan_db",
"alert_script",
"alert_params",
"archive",
"client_settings_tray_access_pw",
"local_encrypt",
"local_compress",
"download_threads",
"hash_threads",
"client_hash_threads",
"image_compress_threads",
"allow_config_max_backups",
"client_rename_detection",
"max_running_jobs_per_client_group",
"ransomware_canary_paths"
];
g.general_settings_list=[
"backupfolder",
"no_images",
"no_file_backups",
"autoshutdown",
"startup_cleanup",
"download_client",
"autoupdate_clients",
"max_sim_backups",
"max_active_clients",
"tmpdir",
"cleanup_window",
"backup_database",
"global_local_speed",
"global_internet_speed",
"use_tmpfiles",
"use_tmpfiles_images",
"update_stats_cachesize",
"global_soft_fs_quota",
"use_incremental_symlinks",
"show_server_updates",
"server_url",
"internet_expect_endpoint",
"internet_server_bind_port",
"restore_authkey"
];
g.mail_settings_list=[
"mail_servername",
"mail_serverport",
"mail_username",
"mail_password",
"mail_from",
"mail_ssl_only",
"mail_check_certificate",
"mail_use_smtps",
"mail_admin_addrs"
];
g.internet_settings_list=[
"internet_server",
"internet_server_proxy"
];
g.ldap_settings_list=[
"ldap_login_enabled",
"ldap_server_name",
"ldap_server_port",
"ldap_username_prefix",
"ldap_username_suffix",
"ldap_group_class_query",
"ldap_group_key_name",
"ldap_class_key_name",
"ldap_group_rights_map",
"ldap_class_rights_map",
"testusername",
"testpassword"
];
g.mergable_settings_list=[
"virtual_clients",
"exclude_files",
"include_files",
"default_dirs",
"image_letters",
"vss_select_components",
"archive",
"ransomware_canary_paths"
];
g.client_settings_list=[
"update_freq_incr",
"update_freq_full",
"update_freq_image_incr",
"update_freq_image_full",
"max_file_incr",
"min_file_incr",
"max_file_full",
"min_file_full",
"min_image_incr",
"max_image_incr",
"min_image_full",
"max_image_full",
"startup_backup_delay",
"computername",
"virtual_clients",
"exclude_files",
"include_files",
"default_dirs",
"image_letters",
"internet_speeds",
"local_speed",
"internet_mode_enabled",
"internet_full_file_backups",
"internet_image_backups",
"internet_compress",
"internet_encrypt",
"internet_connect_always",
"vss_select_components",
"local_compress",
"local_encrypt"
];

g.time_span_regex = /^([-]?[\d.]*(@([mon|mo|tu|tue|tues|di|wed|mi|th|thu|thur|thurs|do|fri|fr|sat|sa|sun|so|1-7]\-?[mon|mo|tu|tue|tues|di|wed|mi|th|thu|thur|thurs|do|fri|fr|sat|sa|sun|so|1-7]?\s*[,]?\s*)+\/([0-9][0-9]?:?[0-9]?[0-9]?\-[0-9][0-9]?:?[0-9]?[0-9]?\s*[,]?\s*)+\s*)?[;]?)*$/i;
g.time_span_speed_regex = /^([\d.]*[%]?(@([mon|mo|tu|tue|tues|di|wed|mi|th|thu|thur|thurs|do|fri|fr|sat|sa|sun|so|1-7]\-?[mon|mo|tu|tue|tues|di|wed|mi|th|thu|thur|thurs|do|fri|fr|sat|sa|sun|so|1-7]?\s*[,]?\s*)+\/([0-9][0-9]?:?[0-9]?[0-9]?\-[0-9][0-9]?:?[0-9]?[0-9]?\s*[,]?\s*)+\s*)?[;]?)*$/i;

function validateCommonSettings()
{
	if(!validate_text_regex([{ id: "update_freq_incr", regexp: g.time_span_regex },
							 { id: "update_freq_full", regexp: g.time_span_regex },
							 { id: "update_freq_image_incr", regexp: g.time_span_regex },
							 { id: "update_freq_image_full", regexp: g.time_span_regex } ],
							 getSettingSaveVal) ) return false;
	if(!validate_text_int(["max_file_incr", "min_file_incr", "max_file_full", 
							"min_file_full", "max_image_incr", "min_image_incr", "max_image_full", "min_image_full",
							"startup_backup_delay"], getSettingSaveVal) ) return false;
	if(I('local_speed').value!="-" && !validate_text_regex({ id: "local_speed", regexp: g.time_span_speed_regex}, getSettingSaveVal)) return false;
	if(I('internet_speed') && I('internet_speed').value!="-" && I('internet_speed').value!="" && !validate_text_regex({id: "internet_speed", regexp: g.time_span_speed_regex }, getSettingSaveVal)) return false;
	var backup_window_regex = /^(([mon|mo|tu|tue|tues|di|wed|mi|th|thu|thur|thurs|do|fri|fr|sat|sa|sun|so|1-7]\-?[mon|mo|tu|tue|tues|di|wed|mi|th|thu|thur|thurs|do|fri|fr|sat|sa|sun|so|1-7]?\s*[,]?\s*)+\/([0-9][0-9]?:?[0-9]?[0-9]?\-[0-9][0-9]?:?[0-9]?[0-9]?\s*[,]?\s*)+\s*[;]?\s*)*$/i;
	if(!validate_text_regex([{ id: "backup_window_incr_file", errid: "backup_window", regexp: backup_window_regex },
							 { id: "backup_window_full_file", errid: "backup_window", regexp: backup_window_regex },
							 { id: "backup_window_incr_image", errid: "backup_window", regexp: backup_window_regex },
							 { id: "backup_window_full_image", errid: "backup_window", regexp: backup_window_regex } ], getSettingSaveVal) ) return false;
	if(!validate_text_regex([{ id: "image_letters", regexp: /^(ALL)|(ALL_NONUSB)|(all)|(all_nonusb)|([A-Za-z][;,]?)*$/i }], getSettingSaveVal) ) return false;
	if(!validate_alert_params()) return;
	return true;
}
function getSettingSave(key)
{
	if( (key=="backup_window_incr_file"
		|| key=="backup_window_full_file"
		|| key=="backup_window_incr_image"
		|| key=="backup_window_full_image" )
		&& !g.showing_backup_window_details)
	{
		key= "backup_window_incr_file";
	}
	
	if(typeof g.curr_settings[key].value!="undefined")
		return g.curr_settings[key];
	else if(typeof g.curr_settings[key].use!="undefined")
		return {use: 2, value: ""};
	else
		return {use: 2, value: g.curr_settings[key]};		
}
function getSettingSaveVal(key)
{
	return getSettingSave(key).value;
}
function saveGeneralSettings()
{
	backupWindowChange();
	if(!validate_text_nonempty(["backupfolder"]) ) return;
	if(!validate_text_int(["max_sim_backups", "max_active_clients"]) ) return;
	if(I('global_local_speed').value!="-" && !validate_text_regex([{id: "global_local_speed", regexp: g.time_span_speed_regex}])) return;
	if(I('global_internet_speed') && I('global_internet_speed').value!="-" && !validate_text_regex([{id: "global_internet_speed", regexp: g.time_span_speed_regex}])) return;
	if(!validateCommonSettings() ) return;
	if(!validate_text_regex([{ id: "cleanup_window", regexp: /^(([mon|mo|tu|tue|tues|di|wed|mi|th|thu|thur|thurs|do|fri|fr|sat|sa|sun|so|1-7]\-?[mon|mo|tu|tue|tues|di|wed|mi|th|thu|thur|thurs|do|fri|fr|sat|sa|sun|so|1-7]?\s*[,]?\s*)+\/([0-9][0-9]?:?[0-9]?[0-9]?\-[0-9][0-9]?:?[0-9]?[0-9]?\s*[,]?\s*)+\s*[;]?\s*)*$/i }]) ) return;	
	if(!validate_text_regex([{ id: "server_url", regexp: /(^(http|https):\/\/[\w-]+([\w-]*)+([\w.,@?^=%&amp;:\/~+#-]*[\w@?^=%&amp;\/~+#-])?$)|(^$)/i }])) return;
	
	var internet_pars=getInternetSettings();
	if(internet_pars==null) return;
	
	if(!startLoading()) return;
			
	var pars="";
	for(var i=0;i<g.general_settings_list.length;++i)
	{
		pars+=getPar(g.general_settings_list[i]);
	}
	for(var i=0;i<g.settings_list.length;++i)
	{
		pars+="&"+g.settings_list[i]+"="+encodeURIComponent(getSettingSave(g.settings_list[i]).value);
	}
	new getJSON("settings", "sa=general_save"+pars+internet_pars, show_settings2);
}
function saveMailSettings()
{	
	if(!startLoading()) return;
	var pars="";
	for(var i=0;i<g.mail_settings_list.length;++i)
	{
		pars+=getPar(g.mail_settings_list[i]);
	}
	pars+=getPar("testmailaddr");
	new getJSON("settings", "sa=mail_save"+pars, show_settings2);
}
function saveLdapSettings()
{	
	if(!startLoading()) return;
	var pars="";
	for(var i=0;i<g.ldap_settings_list.length;++i)
	{
		pars+=getPar(g.ldap_settings_list[i]);
	}
	new getJSON("settings", "sa=ldap_save"+pars, show_settings2);
}
function getInternetSettings()
{	
	if(!I('internet_server')) return "";

	var internet_servers = [I("internet_server").value];

	if(internet_servers[0].indexOf(";")!=-1)
	{
		internet_servers = internet_servers[0].split(";");
	}
	
	var internet_server_par = "";
	var internet_server_port = 55415;
	for(var i=0;i<internet_servers.length;++i)
	{
		var internet_server = internet_servers[i];

		var server_regex = /(((;|^)(([\w-]+(\.[\w-]*)*)|((?!0)(?!.*\.)((1?\d?\d|25[0-5]|2[0-4]\d)(\.)){4})))+$)|(^$)|(^(ws|wss):\/\/[\w-]+([\w-]*)+([\w.,@?^=%&amp;:\/~+#-]*[\w@?^=%&amp;\/~+#-])?$)|(^(urbackup):\/\/[\w-]+([\w-]*)+([\w.,@?^=%&amp;:\/~+#-]*[\w@?^=%&amp;\/~+#-])?$)/i;

		if(internet_server.length>0 && internet_server!=="urbackup://" &&
			!server_regex.test(internet_server))
		{
			alert(trans("validate_err_notregexp_internet_server"));
			return null;
		}

		if(internet_server.indexOf("urbackup://")==0)
		{
			var internet_hostname = internet_server.substr(internet_server.indexOf("://")+3);
			if(internet_hostname.indexOf(":")!=-1)		
			{
				internet_port = internet_hostname.substr(internet_hostname.indexOf(":")+1);
				internet_hostname = internet_hostname.substr(0, internet_hostname.indexOf(":"));
				if(internet_port.indexOf("/")!=-1)
				{
					internet_port = internet_port.substr(0, internet_port.indexOf("/"));
				}
				internet_server_port = parseInt(internet_port);
			}
			internet_server = internet_hostname;
		}
		internet_server_par+=internet_server;
		if(i+1<internet_servers.length)
			internet_server_par+=";";
	}	

	var pars="";
	pars+="&internet_server="+encodeURIComponent(internet_server_par);
	pars+="&internet_server_port="+encodeURIComponent(internet_server_port);

	if(I("internet_server_proxy"))
	{
		if(!validate_text_regex([{ id: "internet_server_proxy", regexp: /(^(http|https):\/\/[\w-]+([\w-]*)+([\w.,@?^=%&amp;:\/~+#-]*[\w@?^=%&amp;\/~+#-])?$)|(^$)/i }])) return null;
	}
	
	for(var i=0;i<g.internet_settings_list.length;++i)
	{
		if(g.internet_settings_list[i]!="internet_server")
			pars+=getPar(g.internet_settings_list[i]);
	}
	return pars;
}
function clientSettings(clientid, idx)
{
	if(!startLoading()) return;
	g.settings_nav_pos=idx*1;
	new getJSON("settings", "sa=clientsettings&t_clientid="+clientid, show_settings2);
}
function groupSettings(groupid, idx)
{
	if(!startLoading()) return;
	g.settings_nav_pos=idx*1;
	new getJSON("settings", "sa=clientsettings&t_clientid="+(groupid*-1), show_settings2);
}
function generalSettings()
{
	if(!startLoading()) return;
	g.settings_nav_pos=0;
	new getJSON("settings", "sa=general", show_settings2);
}
function mailSettings()
{
	if(!startLoading()) return;
	g.settings_nav_pos=g.mail_nav_pos_offset;
	new getJSON("settings", "sa=mail", show_settings2);
}
function ldapSettings()
{
	if(!startLoading()) return;
	g.settings_nav_pos=g.ldap_nav_pos_offset;
	new getJSON("settings", "sa=ldap", show_settings2);
}
function internetSettings()
{
	if(!startLoading()) return;
	g.settings_nav_pos=g.internet_nav_pos_offset;
	new getJSON("settings", "sa=internet", show_settings2);
}
function changeSettingsGroupMembership(clientid)
{
	saveClientSettings(clientid, true);
}
function saveClientSettings(clientid, skip)
{
	if(!startLoading()) return;
	
	backupWindowChange();
	
	var pars="";
	if(clientid>0)
	{
		pars+=getPar("overwrite");
	}
	else //group
	{
		pars+="&overwrite=true";
	}
	if(!skip)
	{
		if(!validateCommonSettings())
		{
			stopLoading();
			return;
		}
		for(var i=0;i<g.settings_list.length;++i)
		{
			if(typeof g.curr_settings[g.settings_list[i]]=="undefined"
				|| typeof g.curr_settings[g.settings_list[i]].value == "undefined")
				continue;

			pars+="&"+g.settings_list[i]+"="+encodeURIComponent(getSettingSave(g.settings_list[i]).value);
			pars+="&"+g.settings_list[i]+".use="+getSettingSave(g.settings_list[i]).use;
		}
	}
	else
	{
		pars+="&no_ok=true";
	}

	if(clientid<=0) //group
	{
		if(g.settings_group_changes.length>0)
		{
			var group_mem_changes="";
			for(var i=0;i<g.settings_group_changes.length;++i)
			{
				if(group_mem_changes.length>0)
				{
					group_mem_changes+=";";
				}
				group_mem_changes+=g.settings_group_changes[i].clientid+"-"+g.settings_group_changes[i].groupid;
			}
			
			pars+="&group_mem_changes="+group_mem_changes;
		}
	}
	else
	{
		if(I("group_member_selectpicker"))
		{
			var groupid = I("group_member_selectpicker")[I("group_member_selectpicker").selectedIndex].id;
			pars+="&memberof="+groupid;
		}
	}
	
	new getJSON("settings", "sa=clientsettings_save&t_clientid="+clientid+pars, show_settings2);
}
function userSettings()
{
	if(!startLoading()) return;
	g.settings_nav_pos=g.user_nav_pos_offset-1;
	new getJSON("settings", "sa=listusers", show_settings2);
}
function createUser()
{
	var d="";
	if(g.num_users==0)
		d="disabled=\"disabled\"";
		
	var rights="<select id=\"rights\" size=\"1\" style=\"width: 250px\" "+d+" class=\"selectpicker\" data-container=\"body\" data-live-search=\"true\">";
	var admin_str = trans("admin_create");
	if(!admin_str) admin_str = trans("admin");	
	rights+="<option value=\"-1\">"+trans("admin")+"</option>";
	
	for(var i=0;i<g.settings_clients.length;++i)
	{
		var obj=g.settings_clients[i];
		rights+="<option value=\""+obj.id+"\">"+obj.name+"</option>";
	}
	
	rights+="</select>";
	
	var ndata="";
	if(g.num_users==0)
		ndata=dustRender("settings_user_create_admin", { rights: rights });
	else
		ndata=dustRender("settings_user_create", { rights: rights });
	if(g.data_f!=ndata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=ndata;
		g.data_f=ndata;
	}
	
	$("#rights").selectpicker();
	
	if(g.num_users==0)
	{
		I('password1').focus();
	}
	else
	{
		I('username').focus();
	}
}
function generateRightsParam(t_rights)
{
	var r="";
	var idx="";
	for(var i=0;i<t_rights.length;++i)
	{
		if(i!=0)
			r+="&";
		r+=i+"_domain="+t_rights[i].domain;
		r+="&"+i+"_right="+t_rights[i].right;
		idx+=(i+"");
		if(i+1<t_rights.length)
		{
			idx+=",";
		}
	}
	r+="&idx="+idx;
	return encodeURIComponent(r);
}
function adminRights()
{
	return ([ { domain: "all", right: "all" } ]);
}
function createUser2()
{
	var username=I('username').value;
	var password1=I('password1').value;
	var password2=I('password2').value;
	
	if( username.length==0 )
	{	
		alert(trans("username_empty"));
		I('username').focus();
		return;
	}
	
	if( password1.length==0 )
	{
		alert(trans("password_empty"));
		I('password1').focus();
		return;
	}
	
	if( password1!=password2 )
	{
		alert(trans("password_differ"));
		I('password1').focus();
		return;
	}
	
	var salt=randomString();	
	var password_md5=calcMD5(salt+password1);
	
	var t_rights;
	var cid=I('rights').value;
	if(cid==0 || cid==-1)
	{
		t_rights=adminRights();
	}
	else
	{
		t_rights=g.defaultUserRights(cid);
	}
	
	var pars="&name="+username+"&pwmd5="+password_md5+"&salt="+salt+"&rights="+generateRightsParam(t_rights);
	
	if(!startLoading()) return;
	new getJSON("settings", "sa=useradd"+pars, show_settings2);
}
g.login1=function ()
{
	var username=I('username').value;
	var password=I('password').value;
	
	if( username.length==0 )
	{	
		alert(trans("username_empty"));
		I('username').focus();
		return false;
	}
	if( password.length==0 )
	{
		alert(trans("password_empty"));
		I('password').focus();
		return false;
	}
	
	if(!startLoading()) return false;
	
	if(!g.ldap_enabled)
	{
		new getJSON("salt", "username="+username, login2);
	}
	else
	{
		new getJSON("login", "username="+username+"&password="+password+"&plainpw=1", login3);
	}
	
	return false;
}
function login2(data)
{
	if(data.error==0)
	{
		alert(trans("user_n_exist"));
		stopLoading();
		I('username').focus();
		return;
	}
	else if(data.error==3)
	{
		alert(trans("too_many_login_attempts"));
		stopLoading();
		I('username').focus();
		return;
	}
	
	if(data.ses)
		g.session=data.ses;
	
	var username=I('username').value;
	var password=I('password').value;
	
	var pwmd5 = calcMD5(data.salt+password);
	
	if(data.pbkdf2_rounds>0)
	{
		pwmd5 = sjcl.codec.hex.fromBits(sjcl.misc.pbkdf2(sjcl.codec.hex.toBits(pwmd5), data.salt, data.pbkdf2_rounds));
	}
	
	pwmd5 = calcMD5(data.rnd+pwmd5);
	
	new getJSON("login", "username="+username+"&password="+pwmd5, login3);
}
function login3(data)
{
	stopLoading();
	if(data.error==2)
	{
		alert(trans("password_wrong"));
		I('password').focus();
		return;
	}
	else if(data.error==3)
	{
		alert(trans("too_many_login_attempts"));
		I('password').focus();
		return;
	}
	
	if(data.session)
		g.session=data.session;
	
	storeSession(g.session);
	setAllowedNavItems(data);
	showUserMenu(data.username);
	
	build_main_nav();
	show_status1();
}
function showUserMenu(username)
{
	if(username==null)
	{
		I('user_menu').style.display="none";
		return;
	}
	I('user_menu_name').textContent=username;
	I('user_menu').style.display="block";
}
function logout()
{
	if(!startLoading()) return;
	
	new getJSON("logout", "", logout2);
}
function logout2(data)
{
	stopLoading();
	g.session="";
	storeSession("");
	startup();
}
function setAllowedNavItems(data)
{
	g.allowed_nav_items = [];
	if(data.status!="none")
	{
		g.allowed_nav_items.push(6);
	}
	if(data.progress!="none")
	{
		g.allowed_nav_items.push(5);
	}
	if(data.browse_backups!="none")
	{
		g.allowed_nav_items.push(4);
	}
	if(data.logs!="none")
	{
		g.allowed_nav_items.push(3);
	}
	if(data.graph!="none")
	{
		g.allowed_nav_items.push(2);
	}
	if(data.settings!="none")
	{
		g.allowed_nav_items.push(1);
	}
}
g.session_timeout_cb = function ()
{
	clearTimeout(g.refresh_timeout);
	g.refresh_timeout=-1;
	stopLoading();
	alert(trans("session_timeout"));
	I('main_nav').innerHTML="";
	I('nav_pos').innerHTML="";
	g.session="";
	storeSession("");
	startup();
}
function deleteUser(uid)
{
	var c=confirm(trans("really_del_user"));
	if(c)
	{
		if(!startLoading()) return;
		new getJSON("settings", "sa=removeuser&userid="+uid, show_settings2);
	}
}
function changeUserPassword(uid, name)
{
	var ndata=dustRender("settings_user_pw_change", {userid: uid, username: name});
	if(g.data_f!=ndata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=ndata;
		g.data_f=ndata;
	}
	I('password1').focus();
}
function changePW(el)
{
	if(I('clientpicker'))
	{
		I('clientpicker').selectedIndex=-1;
	}
	$("#change_pw_el").addClass("active");
	$("#client_settings_el").removeClass("active");
	var ndata=dustRender("change_pw");
	g.settings_nav_pos=g.user_nav_pos_offset-1;
	if(g.data_f!=ndata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=ndata;
		g.data_f=ndata;
	}
	I('old_password').focus();
}
function doChangePW()
{	
	var password1=I('password1').value;
	var password2=I('password2').value;
	
	if( password1.length==0 )
	{
		alert(trans("password_empty"));
		I('password1').focus();
		return;
	}
	
	if( password1!=password2 )
	{
		alert(trans("password_differ"));
		I('password1').focus();
		return;
	}
	
	if(!startLoading()) return;
	new getJSON("salt", "", doChangePW2);
}
function doChangePW2(data)
{
	if(data.error==0)
	{
		alert(trans("user_n_exist"));
		stopLoading();
		I('old_password').focus();
		return;
	}
	
	var password=I('old_password').value;
	var password1=I('password1').value;
	
	var pwmd5 = calcMD5(data.salt+password);
	
	if(data.pbkdf2_rounds>0)
	{
		pwmd5 = sjcl.codec.hex.fromBits(sjcl.misc.pbkdf2(sjcl.codec.hex.toBits(pwmd5), data.salt, data.pbkdf2_rounds));
	}
	
	pwmd5=calcMD5(data.rnd+pwmd5);
	
	var new_salt = randomString();
	var pwmd5_new = calcMD5(new_salt + password1);
		
	var pars="&userid=own&pwmd5="+pwmd5_new+"&salt="+new_salt+"&old_pw="+pwmd5;
	
	new getJSON("settings", "sa=changepw"+pars, doChangePW3);
}

function doChangePW3(data)
{
	stopLoading();
	var ndata;
	if(data.change_ok)
	{
		ndata=dustRender("change_pw_ok");
	}
	else
	{
		var fail_reason="";
		if(data.old_pw_wrong)
		{
			alert(trans("old_pw_wrong"));
			I('old_password').focus();
			return;
		}
		ndata=dustRender("change_pw_fail", {fail_reason: fail_reason});
	}
	if(g.data_f!=ndata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=ndata;
		g.data_f=ndata;
	}
}
function changeUserPW(uid)
{	
	var password1=I('password1').value;
	var password2=I('password2').value;
	
	if( password1.length==0 )
	{
		alert(trans("password_empty"));
		I('password1').focus();
		return;
	}
	
	if( password1!=password2 )
	{
		alert(trans("password_differ"));
		I('password1').focus();
		return;
	}
	
	var salt=randomString();
	var password_md5=calcMD5(salt+password1);
	
	var pars="&userid="+uid+"&pwmd5="+password_md5+"&salt="+salt;
	
	if(!startLoading()) return;
	new getJSON("settings", "sa=changepw"+pars, show_settings2);
}
function transRights()
{
	var n=0;
	while(true)
	{
		var right=I('right'+n);
		var right_trans=I('right_trans'+n);
		if( right!=null && right_trans!=null )
		{
			var t="";
			if(right.value=="all")
			{
				t=trans("right_all");
			}
			else if(right.value=="none")
			{
				t=trans("right_none");
			}
			else
			{
				var s=right.value.split(",");
				for(var j=0;j<s.length;++j)
				{
					var f=false;
					var fn="";
					for(var k=0;k<g.settings_clients.length;++k)
					{
						if(g.settings_clients[k].id==s[j])
						{
							fn=g.settings_clients[k].name;
							f=true;
							break;
						}
					}
					
					if(f)
					{
						if(t.length>0)t+=",";
						t+=fn;
					}
				}
			}
			right_trans.value=t;
			
		}
		else
		{
			break;
		}
		++n;
	}
}

function changeUserRights(uid, name)
{
	var rows="";
	for(var i=0;i<g.user_rights[uid].length;++i)
	{
		var obj=g.user_rights[uid][i];
		obj.userid=uid;
		obj.username=name;
		obj.n=i;
		
		
		rows+=dustRender("settings_user_rights_change_row", obj);
	}
	var ndata=dustRender("settings_user_rights_change", {userid: uid, username: name, rows: rows});
	if(g.data_f!=ndata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=ndata;
		g.data_f=ndata;
	}
	transRights();
}
function deleteDomain(uid, name, n)
{
	g.user_rights[uid].splice(n,1);
	changeUserRights(uid, name);
}
function addNewDomain(uid, name)
{
	obj={ domain: "", right: ""};
	g.user_rights[uid].push(obj);
	changeUserRights(uid, name);
}
function submitChangeUserRights(uid)
{
	if(!startLoading()) return false;
	
	var n=0;
	var rights=[];
	while(true)
	{
		var right=I('right'+n);
		var domain=I('domain'+n);
		if( right!=null && domain!=null )
		{
			rights.push( { right: right.value, domain: domain.value } );
		}
		else
		{
			break;
		}
		++n;
	}
	
	new getJSON("settings", "sa=updaterights&userid="+uid+"&rights="+generateRightsParam(rights), show_settings2);
}

function saveReportSettings()
{
	if(!startLoading()) return;
	clearTimeout(g.refresh_timeout);
	g.refresh_timeout=-1;
	
	logs_add_mail();
	
	var params="d=d";
	params+=getPar("report_mail");
	params+=getPar("report_sendonly");
	params+=getPar("report_loglevel");
	
	new getJSON("logs", params, show_logs2);
}

function show_logs1(params)
{
	if(!startLoading()) return;
	clearTimeout(g.refresh_timeout);
	g.refresh_timeout=-1;
	if(!params)params="";
	new getJSON("logs", params, show_logs2);
	
	g.main_nav_pos=3;
	build_main_nav();
	I('nav_pos').innerHTML="";
}

function show_logs2(data)
{
	stopLoading();
	
	var live_log_clients="";
	if(data.clients && !data.log)
	{
		var np="";
		np+="<form class=\"form-inline\" role=\"form\">";
		np+="<div class=\"form-group\">";
		np+="<label for=\"logsfilter\">";
		np+=trans("filter")+": ";
		np+="</label>";
		np+=dustRender("logs_filter");
		np+="<span style=\"margin-left:20px\">";
		np+="<select onchange=\"logClientChange()\" id=\"logclients\" class=\"selectpicker\" data-container=\"body\" data-live-search=\"true\">";
		np+="<option value=\"-1\">"+trans("all_clients")+"</option>";
		for(var i=0;i<data.clients.length;++i)
		{
			var obj=data.clients[i];
			var c="";
			if(data.filter && obj.id==data.filter)
			{
				c="selected=\"selected\"";
			}
			np+="<option value=\""+obj.id+"\" "+c+">";
			np+=obj.name;
			np+="</option>";
		}
		np+="</span>";
		np+="</div>";
		np+="</form>";
		
		
		I('nav_pos').innerHTML=np;
		$("#logclients").selectpicker();
		
		I('logsfilter').selectedIndex=2-data.ll;
		
		if(data.all_clients)
		{
			live_log_clients+="<option value=\"0\">"+trans("all_clients")+"</option>";
		}		
		for(var i=0;i<data.log_right_clients.length;++i)
		{
			var obj=data.log_right_clients[i];
			live_log_clients+="<option value=\""+obj.id+"\">"+obj.name+"</option>";
		}
	}
	else
	{
		var np=dustRender("log_single_filter");
		I('nav_pos').innerHTML=np;
	}
	
	var ndata="";
	
	if(data.logs)
	{
		var rows="";
		for(var i=0;i<data.logs.length;++i)
		{
			var obj=data.logs[i];
			
			if(obj.errors>0)
				obj.eclass="danger";
			
			if(obj.warnings>0)
				obj.wclass="warning";
				
			var action=0;
			if(obj.restore!=0)
			{
				if(obj.image==0)
				{
					action=8;
				}
				else
				{
					action=9;
				}
			}
			else if(obj.image==0)
			{
				if(obj.resumed==0)
				{
					if(obj.incremental>0)
						action=1;
					else
						action=2;
				}
				else
				{
					if(obj.incremental>0)
						action=5;
					else
						action=6;
				}
			}
			else
			{
				if(obj.incremental>0)
					action=3;
				else
					action=4;
			}
			var a="action_"+action;
			
			obj.action=trans(a);
			
			obj.time = format_unix_timestamp(obj.time);
			
			rows+=dustRender("logs_row", obj);
		}
		if(data.logs.length==0)
			rows=dustRender("logs_none");
			
			
		var sel="selected=\"selected\"";
		
		var td={};
		td.rows=rows;
		td.report_mail=data.report_mail;
		td.sel_all=(data.report_sendonly==0)?sel:"";
		td.sel_failed=(data.report_sendonly==1)?sel:"";
		td.sel_succ=(data.report_sendonly==2)?sel:"";
		td.sel_failed_clienttimeout=(data.report_sendonly==3)?sel:"";
		td.sel_info=(data.report_loglevel==0)?sel:"";
		td.sel_warn=(data.report_loglevel==1)?sel:"";
		td.sel_error=(data.report_loglevel==2)?sel:"";
		td.live_log_clients=live_log_clients;
		td.can_report_script_edit = data.can_report_script_edit;
		if(data.has_user)
		{
			td.has_user=true;
		}
			
		ndata+=dustRender("logs_table", td);
	}
	
	if(data.log)
	{
		g.logdata=data.log.data;
		var ll=2;
		if(g.has_logfilter)
			ll=g.logfilter;
		var rows=createLog(g.logdata,ll);
		if(rows=="")
			rows=dustRender("log_single_none");
		g.logclientname=data.log.clientname;
		var params="";
		if(g.has_logsfilter)
			params+="ll="+g.logsfilter;
		if(g.has_logclients && g.logclients!=-1)
		{
			if(params.length>0) params+="&";
			params+="filter="+g.logclients;
		}
		ndata+=dustRender("log_single", {rows:rows, name: data.log.clientname, params: params});
	}
	
	if(data.saved_ok)
	{
		ndata+=dustRender("settings_save_ok");
	}	
	
	if(g.data_f!=ndata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=ndata;
		g.data_f=ndata;
	}
	
	$("#live_log_clientid").selectpicker();
	$("#live_log_clientid").prop('selectedIndex', -1);
	
	if(g.has_logfilter && I('logfilter'))
	{
		I('logfilter').selectedIndex=2-g.logfilter;
	}
	
	if(data.logs)
	{
		logs_draw_mail();
	}
}
function logs_draw_mail()
{
	if(!I('report_mail'))
	{
		return;
	}
	var d="";
	var a=I('report_mail').value.split(';');
	for(var i=0;i<a.length;++i)
	{
		if(a[i]!="")
		{
			d+=dustRender("logs_report_mail",  {report_single_mail: a[i], num: i} );
		}
	}
	I('s_report_mails').innerHTML=d;
}
function logs_add_mail()
{
	if(I('report_new_mail').value!='')
	{
		if( I('report_mail').value=='' )
		{
			I('report_mail').value=I('report_new_mail').value;
		}
		else
		{
			I('report_mail').value+=';'+I('report_new_mail').value;
		}
		I('report_new_mail').value="";
		logs_draw_mail();
	}
}
function logs_rm_mail(idx)
{
	var a=I('report_mail').value.split(';');
	var n="";
	for(var i=0;i<a.length;++i)
	{
		if(n.length>0) n+=";";
		
		if(i!=idx)
		{
			n+=a[i];
		}
	}
	I('report_mail').value=n;
	logs_draw_mail();
}
function createLog(d, ll)
{
	var msgs=d.split("\n");
	var rows="";
	for(var i=0;i<msgs.length;++i)
	{
		var obj={};
		obj.level=msgs[i].substr(0,1);
		obj.message=msgs[i].substr(2, msgs[i].length-2);
		obj.time="-";
		
		if(obj.level>=ll && obj.message.length>0)
		{		
			var idx=obj.message.indexOf("-");
			if(idx!=-1)
			{
				obj.time=obj.message.substr(0,idx);
				if(!isNaN(obj.time-0))
				{
					obj.time=format_unix_timestamp(obj.time);
					obj.message=obj.message.substr(idx+1,obj.message.length-idx-1);
				}
				else
				{
					obj.time="-";
				}
			}
			
			if(obj.level==1)
				obj.lstyle="background-color: yellow";
			else if(obj.level==2)
				obj.lstyle="background-color: red";
				
			obj.level=trans("loglevel_"+obj.level);
			
			rows+=dustRender("log_single_row", obj);
		}
	}
	return rows;
}
function logClientChange()
{
	var v=I('logclients').value;
	g.has_logclients=true;
	g.logclients=v;
	if(v==-1)
	{
		if(!startLoading()) return;
		new getJSON("logs", "ll="+I('logsfilter').value, show_logs2);
	}
	else
	{
		if(!startLoading()) return;
		new getJSON("logs", "filter="+v+"&ll="+I('logsfilter').value, show_logs2);
	}
	updateLogsParam();
}
g.tabMouseClickLogs=function(logid)
{
	if(!startLoading()) return;
	new getJSON("logs", "logid="+logid, show_logs2);
}
function logFilterChange()
{
	var v=I('logfilter').value;
	
	g.has_logfilter=true;
	g.logfilter=v;
	
	var rows=createLog(g.logdata,v);
	if(rows=="")
			rows=dustRender("log_single_none");
	var ndata=dustRender("log_single", {rows:rows, name: g.logclientname});
	
	if(g.data_f!=ndata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=ndata;
		g.data_f=ndata;
	}
}
function logsFilterChange()
{
	var v=I('logsfilter').value;
	var v2=I('logclients').value;
	
	g.has_logsfilter=true;
	g.logsfilter=v;
	g.has_logfilter=true;
	g.logfilter=v;
	
	if(v2==-1)
	{
		if(!startLoading()) return;
		new getJSON("logs", "ll="+v, show_logs2);
	}
	else
	{
		if(!startLoading()) return;
		new getJSON("logs", "filter="+v2+"&ll="+v, show_logs2);
	}
	updateLogsParam();
}
function updateLogsParam()
{
	var p="";
	if(g.has_logsfilter)
	{
		p="ll="+g.logsfilter;
	}
	if(g.has_logclients && g.logclients!=-1)
	{
		if(p.length>0) p+="&";
		p+="filter="+g.logclients;
	}
	if(!g.nav_params)
		g.nav_params={};
	g.nav_params[3]=p;
	build_main_nav();
}
function show_live_log()
{
	var clientid=I('live_log_clientid').value;
	var win = window.open('', '_blank', '');
	var live_log_page = dustRender("live_log", {session: g.session, clientid: clientid, 
												clientname: I('live_log_clientid').options[I('live_log_clientid').selectedIndex].text,
												jquery_js: I("jquery_js").src,
												dust_js: I("dust_js").src,
												templates_js: I("templates_js").src,
												urbackup_functions_js: I("urbackup_functions_js").src});
	I('live_log_clientid').selectedIndex=-1;
	win.document.write(live_log_page);
	win.document.close();
	win.focus();
}
function showBackupLiveLog(clientid, clientname, logId)
{
	var win = window.open('', '_blank', '');
	var live_log_page = dustRender("live_log", {session: g.session, clientid: clientid,
												clientname: clientname,
												logid: logId,
												jquery_js: I("jquery_js").src,
												dust_js: I("dust_js").src,
												templates_js: I("templates_js").src,
												urbackup_functions_js: I("urbackup_functions_js").src });
	win.document.write(live_log_page);
	win.document.close();
	win.focus();
}
function removeClient(clientid)
{
	var b=confirm(trans("really_remove_client"));
	if(b)
	{
		show_status1("", false, [clientid]);
	}
}
function removeClients(clientid)
{
	if(clientid)
	{
		removeClient(clientid);
		return;
	}
	
	var cbs=document.getElementsByName("status_selected");
	var ids=[];
	for(var i=0;i<cbs.length;++i)
	{
		if(cbs[i].checked)
		{
			ids.push(cbs[i].value);
		}
	}
	if(ids.length==1)
	{
		removeClient(ids[0]);
		return;
	}
	else if(ids.length>0)
	{	
		var b=confirm(trans("really_remove_clients"));
		if(b)
		{
			show_status1("", false, ids);
		}
	}
	else
	{
		alert(trans("no_client_selected"));
	}
}
function selectClientsToggle()
{
	if(I("status_selected_toggle").checked)
	{
		selectAllClients();
	}
	else
	{
		selectNoClients();
	}
}
function selectAllClients()
{
	var cbs=document.getElementsByName("status_selected");
	for(var i=0;i<cbs.length;++i)
	{
		cbs[i].checked=true;
	}
}
function selectNoClients()
{
	var cbs=document.getElementsByName("status_selected");
	for(var i=0;i<cbs.length;++i)
	{
		cbs[i].checked=false;
	}
}
function stopRemove(clientid)
{
	show_status1("", false, [clientid], true);
}
function unarchive_single(backupid, clientid)
{
	if(!startLoading()) return;
	new getJSON("backups", "sa=backups&clientid="+clientid+"&unarchive="+backupid, show_backups2);
}
function archive_single(backupid, clientid)
{
	if(!startLoading()) return;
	new getJSON("backups", "sa=backups&clientid="+clientid+"&archive="+backupid, show_backups2);
}
function deleteBackup(clientid, backupid)
{
	if(!startLoading()) return;
	new getJSON("backups", "sa=backups&clientid="+clientid+"&delete="+backupid, show_backups2);
}
function stopDeleteBackup(clientid, backupid)
{
	if(!startLoading()) return;
	new getJSON("backups", "sa=backups&clientid="+clientid+"&stop_delete="+backupid, show_backups2);
}
function deleteBackupNow(clientid, backupid)
{
	if(!startLoading()) return;
	new getJSON("backups", "sa=backups&clientid="+clientid+"&delete_now="+backupid, show_backups2);
}
function addArchiveItem(global)
{
	if(!validate_text_nonempty(["archive_every"])) return;
	if(I('archive_for_unit').value!="i")
	{
		if(!validate_text_nonempty(["archive_for"])) return;
	}
	if(!validate_text_regex([{id: "archive_window", regexp: /^((([0-9]+,?)+)|\*);((([0-9]+,?)+)|\*);((([0-9]+,?)+)|\*);((([0-9]+,?)+)|\*)$/i } ]) ) return;

	if(!g.curr_archive_item_id )
		g.curr_archive_item_id=1;
	else
		g.curr_archive_item_id+=1;
	
	addArchiveItemInt(parseInt(I('archive_every').value), I('archive_every_unit').value, parseInt(I('archive_for').value), I('archive_for_unit').value, 
		I('archive_backup_type').value, -1, I('archive_window').value, I('archive_letters').value, (global?"-":-1), g.curr_archive_item_id, global, 2);

	updateArchiveParams();
}
function getTimelengthSeconds(tl, unit)
{
	tl*=60*60;
	if(unit!='h')
	{
		tl*=24;
		if(unit!='d')
		{
			tl*=7;
			if(unit!='w')
			{
				tl*=4.345;
				if(unit!='m')
				{
					tl*=12;
				}
			}
		}
	}
	return tl;
}
function getTimelengthUnit(tl, unit)
{
	tl/=3600;
	if(unit!='h')
	{
		tl/=24;
		if(unit!='d')
		{
			tl/=7;
			if(unit!='w')
			{
				tl/=4.345;
				if(unit!='m')
				{
					tl/=12;
				}
			}
		}
	}
	return tl;
}
function addPlural(val, str)
{
	if(val!=1)
		return str+"s";
	else
		return str;
}
function dectorateTimelength(tl, unit)
{
	if(unit=='h') tl+=" "+trans(addPlural(tl, "hour"));
	else if(unit=='d') tl+=" "+trans(addPlural(tl,"day"));
	else if(unit=='w') tl+=" "+trans(addPlural(tl,"week"));
	else if(unit=='m') tl+=" "+trans(addPlural(tl,"month"));
	else if(unit=='y') tl+=" "+trans(addPlural(tl,"year"));
	else if(unit=='i') tl=trans("forever");
	return  tl;
}
function backupTypeStr(bt)
{
	if(bt=="incr_file") return trans("action_1");
	else if(bt=="full_file") return trans("action_2");
	else if(bt=="file") return trans("file_backup");
	else if(bt=="image") return trans("image_backup");
	else if(bt=="incr_image") return trans("action_3");
	else if(bt=="full_image") return trans("action_4");
}
function getArchiveTable()
{
	var archive_table=I('archive_table').childNodes[1];
	return archive_table;
}
function archiveTableClear()
{
	for(var i=0;i<g.curr_archive_items.length;++i)
	{
		var id = g.curr_archive_items[i].archive_uuid;
		if(I("archive_item_"+id))
		{
			getArchiveTable().removeChild(I("archive_item_"+id));
		}
	}
}
function addArchiveItemInt(archive_every, archive_every_unit, archive_for, archive_for_unit, archive_backup_type, next_archival, archive_window, archive_letters, archive_timeleft, archive_uuid, global, source)
{
	archive_every_i=getTimelengthSeconds(archive_every, archive_every_unit);
	archive_for_i=getTimelengthSeconds(archive_for, archive_for_unit);
	if(archive_for_unit=='i')
	{
		archive_for_i=-1;
	}
	archive_every=dectorateTimelength(archive_every, archive_every_unit);
	archive_for=dectorateTimelength(archive_for, archive_for_unit);
	
	var new_item=document.createElement('tr');
	new_item.id = "archive_item_"+archive_uuid;
	
	var archive_letters_str = archive_letters;
	if(archive_letters.length==0)
	{
		archive_letters_str = "-";
	}
	else if(archive_backup_type.indexOf("image")==-1)
	{
		archive_letters_str = "-";
		archive_letters="";
	}

	if(archive_timeleft==null)
		archive_timeleft="-";

	var source_group = !global && source==1;
	var source_here = !global && source==2;
	
	var row_vals={ archive_next: next_archival, archive_every_i: archive_every_i, archive_every: archive_every, archive_every_unit: archive_every_unit,
			archive_for_i: archive_for_i, archive_for: archive_for, archive_for_unit: archive_for_unit,
			archive_backup_type: archive_backup_type, archive_backup_type_str: backupTypeStr(archive_backup_type), archive_window: archive_window, archive_letters: archive_letters,
			archive_letters_str: archive_letters_str, archive_uuid: archive_uuid, show_archive_timeleft: !global, source: source, archive_timeleft: archive_timeleft,
			source_group: source_group, source_here: source_here};
	
	if(archive_timeleft!="-")
	{
		if(archive_timeleft<=0)
		{
			archive_timeleft=trans("wait_for_archive_window");
		}
		else
		{
			archive_timeleft=format_time_seconds(archive_timeleft, true);
		}
		
		row_vals.archive_timeleft=archive_timeleft;
	}
	
	new_item.innerHTML=dustRender("settings_archive_row",  row_vals );
	
	var archive_table=getArchiveTable();
	
	archive_table.appendChild(new_item);

	g.curr_archive_items.push(row_vals);
}
function deleteArchiveItem(id)
{
	if(I("archive_item_"+id))
	{
		getArchiveTable().removeChild(I("archive_item_"+id));
	}
	
	var rerender=false;

	for(var i=0;i<g.curr_archive_items.length;++i)
	{
		var item=g.curr_archive_items[i];
		if(item.archive_uuid==id)
		{
			if(item.source!=2
				&& g.curr_settings["archive"].use & 1)
			{
				
				for(var j=0;j<g.curr_archive_items.length;++j)
				{
					if(g.curr_archive_items[j].source!=2)
						rerender=true;
					g.curr_archive_items[j].source=2;
				}
				g.curr_settings["archive"].use=2;
				renderSettingSwitch("archive");
			}

			g.curr_archive_items.splice(i, 1);
			break;
		}
	}

	updateArchiveParams();

	if(rerender)
	{
		renderArchiveSettings(g.curr_settings_type==0 || g.curr_settings_type==1);
	}
}
function changeArchiveForUnit()
{
	if(I('archive_for_unit').value=='i')
	{
		I('archive_for').type="hidden";
	}
	else
	{
		I('archive_for').type="text";
	}
}
function changeArchiveBackupType()
{
	I('archive_letters').disabled = I('archive_backup_type').value.indexOf("image")==-1;
}
function startBackups(start_type, clientid)
{
	$(this).prop('selectedIndex', -1);
	
	if(start_type=="none")
	{
		return;
	}
	
	if(start_type=="remove")
	{
		removeClients(clientid);
		return;
	}
	
	var ids=[];
	if(clientid)
	{
		ids.push(clientid);
	}
	else
	{
		var cbs=document.getElementsByName("status_selected");
		for(var i=0;i<cbs.length;++i)
		{
			if(cbs[i].checked)
			{
				ids.push(cbs[i].value);
			}
		}
	}
	if(ids.length>0)
	{	
		startLoading();
		new getJSON("start_backup", "start_type="+start_type+"&start_client="+ids.join(","), backups_started);
	}
	else
	{
		alert(trans("no_client_selected"));
	}
}
function backups_started(data)
{
	stopLoading();
	
	if(data.result)
	{
		for(var i=0;i<data.result.length;++i)
		{
			var res = data.result[i];
			
			var text;
			var dom_id;
			if(res.start_type==="full_file" || res.start_type==="incr_file")
			{
				dom_id = 'start_file_backup_'+res.clientid;
				if(res.start_ok)
				{
					text = "<br />"+trans("queued_backup");
				}
				else
				{
					text = "<br />"+trans("starting_backup_failed");
				}
			}
			else
			{
				dom_id = 'start_image_backup_'+res.clientid;
				if(res.start_ok)
				{
					text = "<br />"+trans("queued_backup");
				}
				else
				{
					text = "<br />"+trans("starting_backup_failed");
				}
			}
			
			I(dom_id).style.display="inline";
			I(dom_id).innerHTML = text;
		}
	}
}
function stopBackup(clientid, id)
{
	if(!startLoading()) return;
	
	alert(trans("trying_to_stop_backup"));
	g.progress_stop_client_id=clientid;
	g.progress_stop_id=id;
	show_progress1(true);
}
function recalculateStatistics()
{
	if(!startLoading()) return;
	clearTimeout(g.refresh_timeout);
	g.refresh_timeout=-1;
	
	if(confirm(trans("really_recalculate")))
	{
		new getJSON("usage", "recalculate=true", show_statistics3);
	}
	else
	{
		stopLoading();
	}
}

g.showing_backup_window_details=true;

function setBackupWindowDisplay(display)
{
	I('backup_window_incr_file_row').style.display=display;
	I('backup_window_full_file_row').style.display=display;
	I('backup_window_incr_image_row').style.display=display;
	I('backup_window_full_image_row').style.display=display;
}
function showBackupWindowDetails()
{
	setBackupWindowDisplay("inline");
	I('backup_window_row').style.display="none";
	g.showing_backup_window_details=true;
}
function hideBackupWindowDetails()
{
	g.showing_backup_window_details=true;
	if(I('backup_window_incr_file').value==I('backup_window_full_file').value
	    && I('backup_window_full_file').value==I('backup_window_incr_image').value
	    && I('backup_window_incr_image').value==I('backup_window_full_image').value 
		&& getSettingSave('backup_window_incr_file').use ==  getSettingSave('backup_window_full_file').use
		&& getSettingSave('backup_window_full_file').use ==  getSettingSave('backup_window_incr_image').use
		&& getSettingSave('backup_window_incr_image').use ==  getSettingSave('backup_window_full_image').use )
	{
		setBackupWindowDisplay("none");
		I('backup_window').value=I('backup_window_incr_file').value;
		g.showing_backup_window_details=false;
	}
	else
	{
		showBackupWindowDetails();
	}
}

function backupWindowChange()
{
	if(!g.showing_backup_window_details)
	{
		var val = I('backup_window').value;
		I('backup_window_incr_file').value=val;
		I('backup_window_full_file').value=val;
		I('backup_window_incr_image').value=val;
		I('backup_window_full_image').value=val;
	}
}

g.maximize_or_minimize = function(refresh)
{
	if(I('boostrap_container').className==="container")
	{
		I('boostrap_container').className='container-fluid';
		I('maximize').innerHTML=trans('Minimize');
		var d = new Date();
		d.setTime(d.getTime() + 365*24*60*60*1000);		
		document.cookie="bootstrap_maximize=true; expires="+d.toUTCString()+"";
		if(window.localStorage)
		{
			window.localStorage.setItem('bootstrap_maximize', 'true');
		}
		g.maximized=true;
	}
	else
	{
		I('boostrap_container').className='container';
		I('maximize').innerHTML=trans('Maximize'); 
		document.cookie="bootstrap_maximize=";
		if(window.localStorage)
		{
			window.localStorage.setItem('bootstrap_maximize', 'false');
		}
		g.maximized=false;
	}
	
	if($("#status_table"))
	{
		$("#status_table").DataTable().columns.adjust().draw();
	}
	
	if($("#statistics_table"))
	{
		$("#statistics_table").DataTable().columns.adjust().draw();
	}
	
	if(refresh)
	{
		refresh_page();
	}
}

function getServerUrlPlaceholder()
{
	return getSiteURL().replace(/^http/, "ws")+"socket";
}

function addNewClient1()
{
	if(!startLoading()) return;
	stopLoading();
	
	var ndata=dustRender("add_client", {server_identity: g.server_identity, server_pubkey: g.server_pubkey, no_internet_server: g.no_internet_server, internet_server_url_placeholder: getServerUrlPlaceholder()});
	
	if(g.data_f!=ndata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=ndata;
		g.data_f=ndata;
	}
}

function addNewClient2()
{	
	if(I("choice_internet_client").checked)
	{
		if(!validate_text_nonempty(['internet_client_name']) )
		{
			return;
		}

		var pars = "clientname="+encodeURIComponent(I("internet_client_name").value)

		if(I("internet_server"))
		{
			var internet_pars = getInternetSettings();
			if(internet_pars==null) return;
			pars += internet_pars;
		}
		
		if(!startLoading()) return;
		new getJSON("add_client", pars, addNewClient3);
	}
	else
	{
		addExtraClient();
	}
}

function addNewClient3(data)
{
	stopLoading();
	
	if(data.already_exists)
	{
		alert(trans("client_exists"));
	}
	else
	{
		data.linux_url = downloadClientURL(data.new_clientid, data.new_authkey, "linux");
		data.mac_url = downloadClientURL(data.new_clientid, data.new_authkey, "mac");
		if(data.internet_server_proxy)
		{
			data.internet_proxy_settings = " --proxy \""+unescapeHTML(data.internet_server_proxy)+"\"";
		}
		var ndata=dustRender("client_added", data);
	
		if(g.data_f!=ndata)
		{
			$("#data_f").empty();
			I('data_f').innerHTML=ndata;
			g.data_f=ndata;
		}
	}
}
function aboutUrBackup()
{
	if(!startLoading()) return;
	stopLoading();
	
	var ndata=dustRender("about_urbackup", {version: I('server_version_full').innerHTML.trim()});
	if(g.data_f!=ndata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=ndata;
		g.data_f=ndata;
	}
	I('nav_pos').innerHTML="";
}
function show_scripts1()
{
	if(!startLoading()) return;
	new getJSON("scripts", "sa=get_alert", show_scripts2);
	I('nav_pos').innerHTML="";
}
function disable_alert_edit(b)
{
	I("remove_alert_script_btn").disabled=b;
	I("add_param_btn").disabled=b;
	I("save_alert_script_btn").disabled=b;
	for(var i=0;i<g.alert_script_idx.length;++i)
	{
		var idx = g.alert_script_idx[i];
		I("alert_name_"+idx).disabled=b;
		I("alert_label_"+idx).disabled=b;
		I("alert_default_"+idx).disabled=b;
		I("alert_remove_"+idx).disabled=b;
		I("alert_type_"+idx).disabled=b;
	}
}
function show_scripts2(data)
{
	stopLoading();
	
	var script_options = "";
	
	for(var i=0;i<data.scripts.length;++i)
	{
		var script = data.scripts[i];
		var selected="";
		if(script.id==data.id)
		{
			selected=" selected=\"selected\"";
		}
		script_options += "<option value=\""+script.id+"\""+selected+">"+escapeHTML(script.name)+"</option>";
	}
	
	g.alert_script_id = data.id;
	g.alert_script_idx = [];
	var params_html = "";
	for(var j=0;j<data.params.length;++j)
	{
		var param = data.params[j];
		param.idx = j;
		param.default_value = unescapeHTML(param.default_value);
		var sel="selected=\"selected\""
		if(param.type=="num")
			param.dtype_num=sel;
		else if(param.type=="int")
			param.dtype_int=sel;
		else if(param.type=="bool")
			param.dtype_bool=sel;
		else if(param.type=="choice")
			param.dtype_choice=sel;
		else if(param.type=="interval")
			param.dtype_interval=sel;
		params_html+=dustRender("alert_script_edit_params", param);
		g.alert_script_idx.push(j);
	}
	
	var tdata = dustRender("alert_script_edit", {alert_scripts: script_options, mod_alert_params: params_html, saved_ok: data.saved_ok} );
	
	if(g.data_f!=tdata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=tdata;
		g.data_f=tdata;
	}
	
	if(data.saved_ok)
	{
		setTimeout(remove_saved_ok, 5000);
	}
	
	require.config({ paths: { 'vs': 'js/vs' }});

	require(['vs/editor/editor.main'], function() {
		g.editor = monaco.editor.create(document.getElementById('editor'), {
			value: unescapeHTML(data.script),
			language: 'lua'
		});
	});
	
	if(data.id==1 || data.id%100000==0)
	{
		disable_alert_edit(true);
	}
}
function removeAlertParam(idx)
{
	g.alert_script_idx.splice( $.inArray(idx, g.alert_script_idx), 1 );
	I("alert_param_"+idx).remove();
}
function alertAddParam()
{
	if(g.alert_script_idx.length==0)
	{
		idx = 0;
	}
	else
	{
		idx = Math.max.apply(null, g.alert_script_idx) + 1;
	}
	
	I("alert_script_params").innerHTML += dustRender("alert_script_edit_params", {idx: idx});
	g.alert_script_idx.push(idx);
}
function addAlertScript()
{
	var name = prompt(trans("new_alert_script_name"));
	if(name!=null)
	{
		g.alert_script_id=-1;
		I("alert_script").innerHTML+="<option value=\"-1\" selected=\"selected\">"+escapeHTML(name)+"</option>";
		disable_alert_edit(false);
	}
}
function removeAlertScript()
{
	if(confirm(trans("confirm_alert_script_remove")))
	{
		if(!startLoading()) return;
		new getJSON("scripts", "sa=rm_alert&id="+g.alert_script_id, show_scripts2);
	}
}
function saveAlertScript()
{
	if(!startLoading()) return;
	var params = "&name="+encodeURIComponent($("#alert_script option:selected").text());
	for(var i=0;i<g.alert_script_idx.length;++i)
	{
		var idx = g.alert_script_idx[i];
		params+="&"+i+"_name="+encodeURIComponent(I("alert_name_"+idx).value);
		params+="&"+i+"_label="+encodeURIComponent(I("alert_label_"+idx).value);
		params+="&"+i+"_default="+encodeURIComponent(I("alert_default_"+idx).value);
		params+="&"+i+"_type="+encodeURIComponent(I("alert_type_"+idx).value);
	}
	params+="&script="+encodeURIComponent(g.editor.getValue());
	new getJSON("scripts", "sa=set_alert&id="+g.alert_script_id+params, show_scripts2);
}
function showAlertScript()
{
	if(!startLoading()) return;
	new getJSON("scripts", "sa=get_alert&id="+I("alert_script").value, show_scripts2);
}
function show_report_script1()
{
	if(!startLoading()) return;
	new getJSON("scripts", "sa=get_report", show_report_script2);
	I('nav_pos').innerHTML="";
}
function remove_saved_ok()
{
	if(I("saved_ok"))
	{
		I("saved_ok").remove();
	}
}
function show_report_script2(data)
{
	stopLoading();
	
	var tdata = dustRender("report_script_edit", data);
	
	if(g.data_f!=tdata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=tdata;
		g.data_f=tdata;
	}
	
	if(data.saved_ok)
	{
		setTimeout(remove_saved_ok, 5000);
	}
	
	require.config({ paths: { 'vs': 'js/vs' }});

	require(['vs/editor/editor.main'], function() {
		g.editor = monaco.editor.create(document.getElementById('editor'), {
			value: unescapeHTML(data.script),
			language: 'lua'
		});
	});
}
function saveReportScript()
{
	if(!startLoading()) return;
	var params="&script="+encodeURIComponent(g.editor.getValue());
	new getJSON("scripts", "sa=set_report"+params, show_report_script2);
}
function updateAlertScriptParams()
{
	var script_id = I("alert_script").value;
	var aparams = build_alert_params(script_id);
	I("alert_script_params_container").innerHTML = aparams.params;
	update_alert_params(true);
}
function updateArchiveParams()
{
	var setting = g.curr_settings["archive"];
	var home_params = {};
	var home_param_idx = 0;
	setting.use = 0;
	for(var i=0;i<g.curr_archive_items.length;++i)
	{
		var item = g.curr_archive_items[i];
		setting.use = setting.use | item.source;

		var prefix = "c";

		if(g.curr_settings_type==0)
			prefix = "d";
		else if(g.curr_settings_type==1)
			prefix = "g";

		if(item.source==2)
		{
			home_params["every_"+prefix+home_param_idx] = item.archive_every_i;
			home_params["every_unit_"+prefix+home_param_idx] = item.archive_every_unit;
			home_params["for_"+prefix+home_param_idx] = item.archive_for_i;
			home_params["for_unit_"+prefix+home_param_idx] = item.archive_for_unit;
			home_params["backup_type_"+prefix+home_param_idx] = item.archive_backup_type;
			home_params["window_"+prefix+home_param_idx] = item.archive_window;
			home_params["letters_"+prefix+home_param_idx] = item.archive_letters;
			if((item.archive_uuid+"").length>10)
			{
				home_params["uuid_c"+home_param_idx] = item.archive_uuid;
			}
			home_param_idx+=1;
		}
	}

	setting.value = $.param(home_params);
}
function addArchiveItemParams(params, idx, global, source)
{
	var next_archival =  null;
	var archive_every = params["every_"+idx];
	var archive_every_unit = params["every_unit_"+idx];
	var archive_for = params["for_"+idx];
	var archive_for_unit = params["for_unit_"+idx];
	var archive_backup_type = params["backup_type_"+idx];
	var archive_window = params["window_"+idx];
	var archive_letters = params["letters_"+idx];
	var archive_uuid = params["uuid_"+idx];
	var archive_timeleft = null;
	if(params["timeleft_"+idx])
		archive_timeleft = params["timeleft_"+idx];
	if(params["next_archival_"+idx])
		next_archival = params["next_archival_"+idx];

	addArchiveItemInt(getTimelengthUnit(archive_every, archive_every_unit), archive_every_unit,
		getTimelengthUnit(archive_for, archive_for_unit), archive_for_unit, archive_backup_type, next_archival, archive_window, archive_letters, archive_timeleft, 
		archive_uuid, global, source);
}
function renderArchiveSettings(global)
{
	var setting = g.curr_settings["archive"];

	archiveTableClear();
	g.curr_archive_items = [];

	if(setting.use & 1)
	{
		params = deparam(setting.value_group);

		var idx=0;
		while(typeof params["every_d"+idx] != "undefined")
		{
			addArchiveItemParams(params, "d"+idx, global, 1);
			idx+=1;
		}
		idx=0;
		while(typeof params["every_g"+idx] != "undefined")
		{
			addArchiveItemParams(params, "g"+idx, global, 1);
			idx+=1;
		}
	}
	if(typeof setting.use=="undefined" 
		|| setting.use & 2)
	{
		params = deparam(setting.value);

		var prefix="c";
		if(typeof setting.use=="undefined" )
			prefix="d";
		else if(global)
			prefix="g";

		var idx=0;
		while(typeof params["every_"+prefix+idx] != "undefined")
		{
			addArchiveItemParams(params, prefix+idx, global, 2);
			idx+=1;
		}
	}
}

function linux_image_restore1(data)
{
	stopLoading();

	if(!data.ok)
	{
		alert("Error getting linux image restore information");
	}

	data.linux_restore_url = getSiteURL()+"x?a=download_client&restore_image=1&os=linux&authkey="+encodeURIComponent(data.authkey)+"&token="+encodeURIComponent(data.token);
	
	var ndata=dustRender("restore_linux_img", data);
	if(g.data_f!=ndata)
	{
		$("#data_f").empty();
		I('data_f').innerHTML=ndata;
		g.data_f=ndata;
	}
}