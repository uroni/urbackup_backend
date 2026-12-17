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

#include "win_ver.h"
#include <stdio.h>
#include <map>
#include "../stringtools.h"
#include <windows.h>

namespace
{
	std::string wide_to_utf8(const std::wstring& w)
	{
		if (w.empty()) return std::string();
		int len = WideCharToMultiByte(CP_UTF8, 0, w.c_str(), static_cast<int>(w.size()), nullptr, 0, nullptr, nullptr);
		if (len <= 0) return std::string();
		std::string ret(len, '\0');
		WideCharToMultiByte(CP_UTF8, 0, w.c_str(), static_cast<int>(w.size()), &ret[0], len, nullptr, nullptr);
		return ret;
	}

	std::string read_cv_string(const wchar_t* name)
	{
		HKEY key;
		if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion", 0,
			KEY_QUERY_VALUE | KEY_WOW64_64KEY, &key) != ERROR_SUCCESS)
		{
			return std::string();
		}
		wchar_t buf[256] = {};
		DWORD size = sizeof(buf) - sizeof(wchar_t); // keep room for terminating null
		DWORD type = 0;
		LONG rc = RegQueryValueExW(key, name, nullptr, &type, reinterpret_cast<LPBYTE>(buf), &size);
		RegCloseKey(key);
		if (rc != ERROR_SUCCESS || type != REG_SZ)
		{
			return std::string();
		}
		return wide_to_utf8(buf);
	}

	typedef LONG(WINAPI* RtlGetVersionFunc)(PRTL_OSVERSIONINFOW);

	/**
	* Fallback for systems without wmic.exe (removed in Windows 11 24H2+ / 25H2).
	* Produces the same format as the wmic based code, e.g.
	* "Microsoft Windows 11 Pro  (build 26100), 64-bit"
	*/
	std::string get_windows_version_fallback()
	{
		RTL_OSVERSIONINFOW vi = {};
		vi.dwOSVersionInfoSize = sizeof(vi);
		HMODULE ntdll = GetModuleHandleW(L"ntdll.dll");
		RtlGetVersionFunc rtl_get_version = ntdll != nullptr ?
			reinterpret_cast<RtlGetVersionFunc>(GetProcAddress(ntdll, "RtlGetVersion")) : nullptr;
		if (rtl_get_version == nullptr || rtl_get_version(&vi) != 0)
		{
			vi.dwBuildNumber = 0;
		}

		std::string buildnumber = vi.dwBuildNumber != 0 ? convert(static_cast<int64>(vi.dwBuildNumber))
			: read_cv_string(L"CurrentBuild");

		std::string product = read_cv_string(L"ProductName");
		// ProductName still says "Windows 10" on Windows 11 client editions
		if (vi.dwMajorVersion == 10 && vi.dwBuildNumber >= 22000
			&& product.find("Server") == std::string::npos)
		{
			size_t pos = product.find("Windows 10");
			if (pos != std::string::npos)
			{
				product.replace(pos, 10, "Windows 11");
			}
		}

		std::string caption;
		if (!product.empty())
		{
			caption = "Microsoft " + product;
		}

		SYSTEM_INFO si;
		GetNativeSystemInfo(&si);
		std::string osarchitecture;
		switch (si.wProcessorArchitecture)
		{
		case PROCESSOR_ARCHITECTURE_AMD64: osarchitecture = "64-bit"; break;
		case PROCESSOR_ARCHITECTURE_ARM64: osarchitecture = "ARM 64-bit Processor"; break;
		case PROCESSOR_ARCHITECTURE_INTEL: osarchitecture = "32-bit"; break;
		}

		return caption + "  (build " + buildnumber + ")" + (osarchitecture.empty() ? "" : (", " + osarchitecture));
	}

	std::map<std::string, std::string> read_kv(const std::string& cmd)
	{
		FILE* f=_popen(cmd.c_str(), "rt");
		std::map<std::string, std::string> ret;
		if(f!=nullptr)
		{
			std::string data;
			char buf[1024];
			while(!feof(f))
			{
				if(fgets(buf, 1024, f))
				{
					data+=buf;
				}				
			}
			_pclose(f);

			int lc = linecount(data);
			for(int i = 0; i < lc; ++i)
			{
				std::string line = getline(i+1, data);

				std::string key = strlower(trim(getuntil("=", line)));
				std::string value = trim(getafter("=", line));

				ret[key]=value;
			}
		}
		return ret;
	}
}


std::string get_windows_version( void )
{
	std::map<std::string, std::string> m = read_kv("wmic os get buildnumber,caption,CSDVersion /value");
	std::string buildnumber = m["buildnumber"];
	std::string caption = m["caption"];
	std::string CSDVersion = m["csdversion"];
	m = read_kv("wmic os get osarchitecture /value");
	std::string osarchitecture = m["osarchitecture"];

	if (caption.empty() && buildnumber.empty())
	{
		// wmic.exe not available (or failed)
		return get_windows_version_fallback();
	}

	return caption + " "+ CSDVersion +" (build " + buildnumber+")"+ (osarchitecture.empty()?"":(", "+osarchitecture) );
}
