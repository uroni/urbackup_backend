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

#include "../vld.h"
#ifdef _WIN32
#define DLLEXPORT extern "C" __declspec (dllexport)
#else
#define DLLEXPORT extern "C"
#endif

#include <iostream>
#include <memory.h>
#include <stdio.h>
#include <string>

#ifndef STATIC_PLUGIN
#define DEF_SERVER
#endif

#include "../Interface/Server.h"

#ifndef STATIC_PLUGIN
IServer *Server;
#else
#include "../StaticPluginRegistration.h"

extern IServer* Server;

#define LoadActions LoadActions_fsimageplugin
#define UnloadActions UnloadActions_fsimageplugin
#endif

#include "../Interface/Action.h"
#include "../Interface/File.h"
#include "../stringtools.h"
#include "../urbackupcommon/sha2/sha2.h"
#include "../urbackupcommon/mbrdata.h"

#include <stdlib.h>

#include "vhdfile.h"
#include "vhdxfile.h"
#ifndef _WIN32
#include "cowfile.h"
#endif
#include "fs/ntfs.h"
#ifdef _WIN32
#include "fs/ntfs_win.h"
#endif

#include "pluginmgr.h"

#include "CompressedFile.h"

#ifdef _WIN32
#include "win_dialog.h"
#endif
#include "FileWrapper.h"
#include "FSImageFactory.h"
#include "NbdService.h"

#ifdef __linux__
#include <linux/fs.h>
#include <sys/ioctl.h>
#include <sys/types.h>
#include <sys/stat.h> 
#include <fcntl.h>
#include <errno.h>
#endif

#include "ClientBitmap.h"

#include <signal.h>

namespace
{
	volatile sig_atomic_t nbd_serve_stop = 0;

#ifndef _WIN32
	void nbd_serve_stop_handler(int signum)
	{
		nbd_serve_stop = 1;
	}
#endif
}


CImagePluginMgr *imagepluginmgr;

void PrintInfo(IFilesystem *fs);

namespace
{
	bool decompress_vhd(const std::string& fn, const std::string& output)
	{
		std::string tmp_output=output;

		if(fn==output)
		{
			tmp_output+=".tmp";
		}

		IFile* out = Server->openFile(tmp_output, MODE_WRITE);
		ObjectScope out_file(out);

		if(out==NULL)
		{
			Server->Log("Error opening output file \""+output+"\"", LL_ERROR);
			return false;
		}

		if(findextension(fn)=="vhdz")
		{
			std::auto_ptr<VHDFile> vhdfile(new VHDFile(fn, true, 0));

			if(vhdfile->isOpen() && vhdfile->getParent()!=NULL)
			{
				if(vhdfile->isCompressed())
				{
					std::string parent_fn = vhdfile->getParent()->getFilename();
					vhdfile.reset();
					Server->Log("Decompressing parent VHD \""+parent_fn+"\"...", LL_INFO);
					bool b = decompress_vhd(parent_fn, parent_fn);

					if(!b)
					{
						Server->Log("Error decompressing parent VHD", LL_ERROR);
						return false;
					}
				}				
			}
		}

		if (findextension(fn) == "vhdxz")
		{
			std::auto_ptr<VHDXFile> vhdfile(new VHDXFile(fn, true, 0));

			if (vhdfile->isOpen() && vhdfile->getParent() != NULL)
			{
				if (vhdfile->isCompressed())
				{
					std::string parent_fn = vhdfile->getParent()->getFilename();
					vhdfile.reset();
					Server->Log("Decompressing parent VHDX \"" + parent_fn + "\"...", LL_INFO);
					bool b = decompress_vhd(parent_fn, parent_fn);

					if (!b)
					{
						Server->Log("Error decompressing parent VHDX", LL_ERROR);
						return false;
					}
				}
			}
		}

		{
			CompressedFile compFile(fn, MODE_READ, 0);

			if(compFile.hasError())
			{
				if(compFile.hasNoMagic())
				{
					Server->Log("File is not compressed. No need to decompress.", LL_WARNING);
					return true;
				}
				else
				{
					Server->Log("Error while reading compressed file header", LL_ERROR);
					return false;
				}
			}

			int pcdone = -1;
			__int64 decompressed = 0;
			char buffer[32768];
			_u32 read;
			do 
			{
				read = compFile.Read(buffer, 32768);
				if(read>0)
				{
					if(out->Write(buffer, read)!=read)
					{
						Server->Log("Error writing to output file", LL_ERROR);
						return false;
					}
				}
				decompressed+=read;
				int currentpc = static_cast<int>(static_cast<float>(decompressed)/compFile.Size()*100.f+0.5f);
				if(currentpc!=pcdone)
				{
					pcdone=currentpc;
					Server->Log("Decompressing \""+fn+"\"... "+convert(pcdone)+"%", LL_INFO);
				}
			} while (read>0);

			compFile.finish();
		}		

		if(fn==output)
		{
			out_file.clear();
#ifdef _WIN32
			return MoveFileExW(Server->ConvertToWchar(tmp_output).c_str(), Server->ConvertToWchar(fn).c_str(), MOVEFILE_REPLACE_EXISTING)==TRUE;
#else
			return rename(tmp_output.c_str(), fn.c_str())==0;
#endif
		}
		else
		{
			return true;
		}
	}


	IVHDFile* open_device_file(std::string device_verify, bool read_only=true, int64 dst_size = 0,
		std::string parent_fn=std::string(), bool fast_mode=false, const unsigned int new_sector_size=512)
	{
		std::string ext = strlower(findextension(device_verify));
		if(ext=="vhd" || ext=="vhdz")
		{
			if (new_sector_size != 512)
			{
				Server->Log("VHD only supports 512 byte sectors. Disk has " + convert(new_sector_size) +
					" byte sectors. Use VHDX instead.", LL_WARNING);
			}

			if(parent_fn.empty())
				return new VHDFile(device_verify, read_only, dst_size, 2*1024*1024, fast_mode);
			else
				return new VHDFile(device_verify, parent_fn, read_only, fast_mode);
		}
		else if (ext == "vhdx" || ext == "vhdxz")
		{
			if (parent_fn.empty())
				return new VHDXFile(device_verify, read_only, dst_size, 2 * 1024 * 1024, fast_mode, false, 0, new_sector_size);
			else
				return new VHDXFile(device_verify, parent_fn, read_only, fast_mode);
		}
#if !defined(_WIN32) && !defined(__APPLE__)
		else if(ext=="raw")
		{
			return new CowFile(device_verify, read_only, dst_size);
		}
#endif
		else
		{
			Server->Log("Unknown image file extension \""+ext+"\"", LL_ERROR);
			return NULL;
		}
	}
	
	struct partition
	{
		unsigned char boot_flag;       
		unsigned char chs_begin[3];
		unsigned char sys_type;
		unsigned char chs_end[3];
		unsigned int start_sector;
		unsigned int nr_sector;
	};

	void show_progress(int64 pos, int64 max)
	{
		static int count=0;
		++count;
		if(count%1000==0)
		{
			static int lastpc=-1;

			int currentpc = static_cast<int>(static_cast<float>(pos)/max*100.f+0.5f);
			if(currentpc!=lastpc)
			{
				lastpc=currentpc;
				Server->Log("Assembling... "+convert(currentpc)+"%", LL_INFO);
			}
		}
	}

	bool assemble_disk_vhd(const std::string& fn, const std::string& output)
	{
		std::auto_ptr<IVHDFile> in(open_device_file(fn));
		if (in.get() == NULL || !in->isOpen())
		{
			Server->Log("Error opening VHD-File \"" + fn + "\"", LL_ERROR);
			return false;
		}

		int64 total_size = in->getSize();

		std::auto_ptr<IVHDFile> vhdout(open_device_file(output, false, total_size, std::string(), true));
		if (vhdout.get() == NULL || !vhdout->isOpen())
		{
			Server->Log("Error opening output VHD(X)-File \"" + output + "\"", LL_ERROR);
			return false;
		}

		Server->Log("Writing whole disk image " + fn + " into output VHD(x)... length=" + PrettyPrintBytes(total_size));

		std::vector<char> buf(32768);
		for (int64 pos = 0; pos < total_size; pos += buf.size())
		{
			_u32 toread = static_cast<_u32>((std::min)(static_cast<int64>(buf.size()), total_size - pos));

			if (vhd_range_has_sector(in.get(), pos, toread))
			{
				size_t read;
				if (!in->Seek(pos)
					|| !in->Read(buf.data(), toread, read)
					|| read != toread)
				{
					Server->Log("Error reading from input VHD file", LL_ERROR);
					return false;
				}

				if (!vhdout->Seek(pos)
					|| vhdout->Write(buf.data(), toread) != toread)
				{
					Server->Log("Error writing to VHD output file", LL_ERROR);
					return false;
				}
			}

			show_progress(pos + toread, total_size);
		}

		return true;
	}

	bool assemble_vhd(const std::vector<std::string>& fn, const std::string& output)
	{
		//This function leaks currently. Do exit program after function!

		if(fn.empty())
		{
			Server->Log("No input VHD(X)", LL_ERROR);
			return false;
		}

		for (size_t i = 0; i < fn.size(); ++i)
		{
			if (is_disk_mbr(fn[i] + ".mbr"))
			{
				if (fn.size() > 1)
				{
					Server->Log("Image " + fn[i] + " is a whole disk image. It cannot be assembled together with other images.", LL_ERROR);
					return false;
				}

				return assemble_disk_vhd(fn[i], output);
			}
		}

		std::vector<SMBRData> mbrdatas;

		for(size_t i=0;i<fn.size();++i)
		{
			std::auto_ptr<IFile> f(Server->openFile(fn[i]+".mbr", MODE_READ));
			if(f.get()==NULL)
			{
				Server->Log("Could not open MBR file "+fn[i]+".mbr", LL_ERROR);
				exit(1);
			}
			size_t fsize=(size_t)f->Size();
			std::vector<char> buf;
			buf.resize(fsize);
			f->Read(buf.data(), (_u32)fsize);

			CRData mbr(buf.data(), fsize);
			SMBRData mbrdata(mbr);
			if(mbrdata.hasError())
			{
				Server->Log("Error while parsing MBR data", LL_ERROR);
				return false;
			}

			for(size_t j=0;j<mbrdatas.size();++j)
			{
				if(mbrdatas[j].partition_number==mbrdata.partition_number)
				{
					Server->Log("Volume "+mbrdatas[j].volume_name+" ("+
						fn[j]+") has the same partition number as the volume "+mbrdata.volume_name+
						" ("+fn[i]+"). Please make sure you only select volumes from one device.", LL_ERROR);
					return false;
				}
			}

			mbrdatas.push_back(mbrdata);
		}

		if (mbrdatas.empty())
		{
			Server->Log("Could not open any MBR data", LL_ERROR);
			return false;
		}

		SMBRData& mbrdata = mbrdatas[0];

		std::string skip_s=Server->getServerParameter("skip");
		int skip=1024*512;
		if(!skip_s.empty())
		{
			skip=atoi(skip_s.c_str());
		}
		
		std::vector<IFile*> input_files;
		std::vector<IFilesystem*> input_fs;
		std::vector<IFSImageFactory::SPartition> input_partitions;

		input_files.resize(fn.size());
		input_fs.resize(fn.size());
		input_partitions.resize(fn.size());

		int64 total_copy_bytes = 0;
		const int64 c_sector_size=512;
		int64 total_size = 0;
		int64 total_written = 0;

		FSImageFactory img_fak;

		bool gpt_style = false;
		std::vector<IFSImageFactory::SPartition> partitions = img_fak.readPartitions(mbrdata.mbr_data,
			mbrdata.gpt_header, mbrdata.gpt_table, gpt_style, mbrdata.getSectorSize());

		for(size_t i=0;i<fn.size();++i)
		{
			IVHDFile* in = open_device_file(fn[i]);
			if(in==NULL || !in->isOpen())
			{
				Server->Log("Error opening VHD-File \""+fn[i]+"\"", LL_ERROR);
				return false;
			}

			input_files[i] = new FileWrapper(in, skip);

			FSNTFS *ntfs = new FSNTFS(input_files[i], IFSImageFactory::EReadaheadMode_None, false, NULL);

			if(!ntfs->hasError())
			{
				input_fs[i]=ntfs;

				total_copy_bytes+=ntfs->calculateUsedSpace();
			}
			else
			{
				Server->Log("Volume "+mbrdatas[i].volume_name+" not an NTFS volume. Copying all blocks...", LL_WARNING);
				total_copy_bytes+=input_files[i]->Size();
			}

			//partition_number is one-based (MBR slot / GPT entry, like /dev/sdaN). The partition
			//table may have gaps, so look the partition up by its number instead of its position.
			bool found_partition = false;
			for (size_t j = 0; j < partitions.size(); ++j)
			{
				if (partitions[j].number == mbrdatas[i].partition_number)
				{
					input_partitions[i] = partitions[j];
					found_partition = true;
					break;
				}
			}

			if (!found_partition)
			{
				Server->Log("Partition number " + convert(mbrdatas[i].partition_number) + " of input file " + fn[i] +
					" not found in parsed partitions from MBR/GPT", LL_ERROR);
				return false;
			}

			const IFSImageFactory::SPartition& partition = input_partitions[i];

			total_size = (std::max)(total_size, partition.offset + partition.length);
		}		

		if (gpt_style)
		{
			total_size = (std::max)(total_size, mbrdata.backup_gpt_header_pos + mbrdata.getSectorSize());
		}

		int64 curr_pos=0;

		std::auto_ptr<IVHDFile> vhdout(open_device_file(output, false, total_size, std::string(), true, mbrdata.getSectorSize()));
		IFile* vhdout_file = dynamic_cast<IFile*>(vhdout.get());

		if (vhdout.get()==NULL || vhdout_file==NULL || !vhdout->isOpen())
		{
			Server->Log("Error opening output VHD(X)-File \"" + output + "\"", LL_ERROR);
			return false;
		}

		vhdout->Seek(0);

		if(vhdout->Write(mbrdata.mbr_data.data(), static_cast<_u32>(mbrdata.mbr_data.size()))
			!=static_cast<_u32>(mbrdata.mbr_data.size()))
		{
			Server->Log("Error writing MBR", LL_ERROR);
			return false;
		}

		if (mbrdata.gpt_style)
		{
			Server->Log("Writing GPT header...");
			if (vhdout_file->Write(mbrdata.gpt_header_pos, mbrdata.gpt_header) 
				!= mbrdata.gpt_header.size())
			{
				Server->Log("Writing GPT header failed. " + os_last_error_str(), LL_ERROR);
			}

			Server->Log("Writing GPT table...");
			if (vhdout_file->Write(mbrdata.gpt_table_pos, mbrdata.gpt_table) 
				!= mbrdata.gpt_table.size())
			{
				Server->Log("Writing GPT table failed. " + os_last_error_str(), LL_ERROR);
			}

			if (mbrdata.backup_gpt_header_pos != -1)
			{
				Server->Log("Writing GPT backup header...");
				if (vhdout_file->Write(mbrdata.backup_gpt_header_pos, mbrdata.backup_gpt_header) 
					!= mbrdata.backup_gpt_header.size())
				{
					Server->Log("Writing GPT backup header failed. " + os_last_error_str(), LL_ERROR);
				}
			}

			if (mbrdata.backup_gpt_table_pos != -1)
			{
				Server->Log("Writing GPT backup table...");
				if (vhdout_file->Write(mbrdata.backup_gpt_table_pos, mbrdata.backup_gpt_table) 
					!= mbrdata.backup_gpt_table.size())
				{
					Server->Log("Writing backup GPT table failed. " + os_last_error_str(), LL_ERROR);
				}
			}
		}

		if (mbrdata.extra_data_pos != -1)
		{
			Server->Log("Writing extra data at position " + convert(mbrdata.extra_data_pos) + 
				" size " + convert(mbrdata.extra_data.size()) + " ...");
			if (vhdout_file->Write(mbrdata.extra_data_pos, mbrdata.extra_data) != mbrdata.extra_data.size())
			{
				Server->Log("Writing extra data failed. " + os_last_error_str(), LL_ERROR);
			}
		}

		for(size_t i=0;i<fn.size();++i)
		{
			const IFSImageFactory::SPartition& cpart = input_partitions[i];

			int64 out_pos = cpart.offset;
			int64 max_pos = cpart.offset + cpart.length;

			Server->Log("Writing "+fn[i]+" into output VHD(x)... Partition="
				+ convert(mbrdatas[i].partition_number)+" offset=" + convert(out_pos)
				+" length="+PrettyPrintBytes(cpart.length), LL_ERROR);

			if(input_fs[i]!=NULL)
			{
				Server->Log("Optimized by only writing used NTFS sectors...");

				int64 blocksize = input_fs[i]->getBlocksize();
				int64 numblocks = input_fs[i]->getSize()/blocksize;

				for(int64 block=0;block<numblocks;++block)
				{
					IFilesystem::IFsBuffer* buf = input_fs[i]->readBlock(block);
					if(buf!=NULL)
					{
						fs_buffer fsb(input_fs[i], buf);

						vhdout->Seek(out_pos);
						if(vhdout->Write(buf->getBuf(), static_cast<_u32>(blocksize))!=static_cast<_u32>(blocksize))
						{
							Server->Log("Error writing to VHD output file", LL_ERROR);
							return false;
						}
					}					
					
					out_pos+=blocksize;

					if(out_pos>max_pos)
					{
						Server->Log("Trying to write beyond partition", LL_ERROR);
						return false;
					}


					total_written+=blocksize;
					show_progress(total_written, total_size);
				}
			}
			else
			{
				std::vector<char> buf;
				buf.resize(32768);

				vhdout->Seek(out_pos);

				if(out_pos+input_files[i]->Size()>max_pos)
				{
					Server->Log("Trying to write beyond partition (2)", LL_ERROR);
					return false;
				}

				input_files[i]->Seek(0);

				for(int64 pos=0, size=input_files[i]->Size();pos<size;)
				{
					int64 toread = (std::min)(static_cast<int64>(buf.size()), size-pos);

					_u32 read = input_files[i]->Read(buf.data(), static_cast<_u32>(toread));

					if(read!=toread)
					{
						Server->Log("Error reading from input VHD file", LL_ERROR);
						return false;
					}

					if(vhdout->Write(buf.data(), read)!=read)
					{
						Server->Log("Error writing to VHD output file (2)", LL_ERROR);
						return false;
					}

					total_written+=read;
					pos+=read;
					show_progress(total_written, total_size);
				}
			}
		}

		return true;
	}

#ifdef __linux__
#ifdef _DEBUG
	void fibmap_test(std::string fn, std::string bitmap_source)
	{
#ifdef FIBMAP
		//leaks

		std::auto_ptr<IFile> f(Server->openFile(fn, MODE_READ));

		int fd = open64(fn.c_str(), O_RDONLY| O_LARGEFILE);

		if (fd == -1 || f.get()==NULL)
		{
			Server->Log("Error opening " + fn, LL_ERROR);
			return;
		}

		IReadOnlyBitmap* bitmap = NULL;
		CowFile* cowfile = NULL;
		if (next(bitmap_source, 0, "raw:"))
		{
			cowfile = new CowFile(bitmap_source.substr(4), true, 0);
			if (!cowfile->isOpen())
			{
				Server->Log("Error opening cowfile " + bitmap_source, LL_ERROR);
				return;
			}

			FileWrapper* file_wrapper = new FileWrapper(cowfile, 512 * 1024);

			FSNTFS* ntfs = new FSNTFS(file_wrapper, IFSImageFactory::EReadaheadMode_None, false, NULL);

			if (ntfs->hasError())
			{
				Server->Log("Error opening ntfs on cowfile " + bitmap_source, LL_ERROR);
				return;
			}

			bitmap = ntfs;
		}
		else if (next(bitmap_source, 0, "cbitmap:"))
		{
			ClientBitmap* cbitmap = new ClientBitmap(bitmap_source.substr(8));
			if (cbitmap->hasError())
			{
				Server->Log("Error opening client bitmap " + bitmap_source, LL_ERROR);
				return;
			}

			bitmap = cbitmap;
		}
		else
		{
			Server->Log("Unknown bitmap source: " + bitmap_source, LL_ERROR);
			return;
		}
		
		int block_size;
		int rc = ioctl(fd, FIGETBSZ, &block_size);
		if(rc!=0)
		{
			Server->Log("FIGETBSZ ioctl failed with errno "+convert(errno), LL_ERROR);
			return;
		}
		
		Server->Log("Block size: "+convert(block_size)+" File size: "+convert(f->Size()), LL_INFO);

		_u32 exp_block = 0;
		for (int64 i = 0; i < f->Size(); i += block_size)
		{
			_u32 input_blocknum = i / block_size;
			int rc = ioctl(fd, FIBMAP, &input_blocknum);
			int64 blocknum = input_blocknum;

			if (rc != 0)
			{
				Server->Log("FIBMAP ioctl failed with errno "+convert(errno), LL_ERROR);
				return;
			}

			if (cowfile != NULL)
			{
				cowfile->Seek(512*1024 + blocknum * block_size);
				if (!cowfile->has_sector())
				{
					Server->Log("Cowfile does not have block at " + convert(blocknum*block_size), LL_ERROR);
				}
			}

			if (bitmap != NULL)
			{
				if (!bitmap->hasBlock((blocknum*block_size)/bitmap->getBlocksize()))
				{
					Server->Log("Bitmap bit for block at " + convert(blocknum*block_size)+" not set", LL_ERROR);
				}
			}

			if (blocknum!=0 && blocknum != exp_block)
			{
				Server->Log("Block " + convert(i / block_size) + " is at " + convert(blocknum*block_size));
			}

			exp_block = blocknum + 1;
		}
#endif //FIBMAP
	}
#endif
#endif //__linux__
}

DLLEXPORT void LoadActions(IServer* pServer)
{
	Server=pServer;

	std::string compress_file = Server->getServerParameter("compress");
	if(!compress_file.empty())
	{
		IFile* in = Server->openFile(compress_file, MODE_READ_SEQUENTIAL);
		if(in==NULL)
		{
			Server->Log("Cannot open file \""+compress_file+"\" to compress", LL_ERROR);
			exit(1);
		}

		{
			std::string strCompThreads = Server->getServerParameter("compress_threads");
			size_t compThreads = 4;
			if (!strCompThreads.empty())
			{
				compThreads = watoi(strCompThreads);
			}

			Server->deleteFile(compress_file+".urz");
			CompressedFile compFile(compress_file+".urz", MODE_RW_CREATE, compThreads);

			if(compFile.hasError())
			{
				Server->Log("Error opening compressed file", LL_ERROR);
				exit(3);
			}

			char buffer[32768];
			_u32 read;
			do 
			{
				read = in->Read(buffer, 32768);
				if(read>0)
				{
					if(compFile.Write(buffer, read)!=read)
					{
						Server->Log("Error writing to compressed file", LL_ERROR);
						exit(2);
					}
				}			
			} while (read>0);

			compFile.finish();
			delete in;
		}	

		exit(0);
	}

	std::string decompress = Server->getServerParameter("decompress");
	if(!decompress.empty())
	{
		bool selected_via_gui=false;
#ifdef _WIN32
		if(decompress=="SelectViaGUI")
		{
			std::string filter;
			filter += "Compressed image files (*.vhdz;*.vhdxz)";
			filter += '\0';
			filter += "*.vhdz;*.vhdxz";
			filter += '\0';
			filter += '\0';
			std::vector<std::string> res = file_via_dialog("Please select compressed image file to decompress",
				filter, false, true, "");
			if(!res.empty())
			{
				decompress = res[0];
			}
			else
			{
				decompress.clear();
			}
			

			if(decompress.empty())
			{
				exit(1);
			}
			else
			{
				selected_via_gui=true;
			}
		}
#endif

		std::string targetName = decompress;
		if(findextension(decompress)!="vhdz" && findextension(decompress)!="urz"
			&& findextension(decompress) != "vhdxz")
		{
			Server->Log("Unknown file extension: "+findextension(decompress), LL_ERROR);
			exit(1);
		}

		if(!Server->getServerParameter("output_fn").empty() && !selected_via_gui)
		{
			targetName = Server->getServerParameter("output_fn");
		}

		bool b = decompress_vhd(decompress, targetName);		

		exit(b?0:3);
	}

	std::string assemble = Server->getServerParameter("assemble");
	if(!assemble.empty())
	{
		bool selected_via_gui=false;
		std::vector<std::string> input_files;
		std::string output_file;
#ifdef _WIN32
		if(assemble=="SelectViaGUI")
		{
			std::string filter;
			filter += "Image files (*.vhdz;*.vhd;*.vhdxz;*.vhdx)";
			filter += '\0';
			filter += "*.vhdz;*.vhd;*.vhdxz;*.vhdx";
			filter += '\0';
			/*filter += L"Image files (*.vhd)";
			filter += '\0';
			filter += L"*.vhd";
			filter += '\0';*/
			filter += '\0';
			std::vector<std::string> new_input_files;
			do
			{
				new_input_files = file_via_dialog("Please select all the images to assemble into one image. Cancel once finished.",
					filter, true, true, "");
				input_files.insert(input_files.end(), new_input_files.begin(), new_input_files.end());
			} while (!new_input_files.empty());

			filter.clear();
			filter += "Image file (*.vhd)";
			filter += '\0';
			filter += "*.vhd";
			filter += '\0';
			filter += "Image file v2 (*.vhdx)";
			filter += '\0';
			filter += "*.vhdx";
			filter += '\0';
			filter += '\0';

			std::vector<std::string> output_files = file_via_dialog("Please select where to save the output image",
				filter, false, false, "vhdx");

			if(!output_files.empty())
			{
				output_file = output_files[0];
			}			

			selected_via_gui=true;
		}
#endif

		if(!selected_via_gui)
		{
			Tokenize(assemble, input_files, ";");
			output_file = Server->getServerParameter("output_file");
		}

		if(input_files.empty())
		{
			Server->Log("No input files selected", LL_ERROR);
			exit(1);
		}

		if(output_file.empty())
		{
			Server->Log("No output file selected", LL_ERROR);
			exit(1);
		}

		bool b = assemble_vhd(input_files, output_file);		

		exit(b?0:3);
	}


	std::string devinfo=Server->getServerParameter("devinfo");

	if(!devinfo.empty())
	{
		FSNTFS ntfs("\\\\.\\"+devinfo+":", IFSImageFactory::EReadaheadMode_None, false, NULL);
	
		if(!ntfs.hasError())
		{
			Server->Log("Used Space: "+convert(ntfs.calculateUsedSpace())+" of "+convert(ntfs.getSize()));
			Server->Log(convert(((float)ntfs.calculateUsedSpace()/(float)ntfs.getSize())*100.0f)+" %");
		}
	}

	std::string vhdcopy_in=Server->getServerParameter("vhdcopy_in");
	if(!vhdcopy_in.empty())
	{
		Server->Log("VHDCopy.");
		IVHDFile* in = open_device_file(vhdcopy_in);
		if(in==NULL || in->isOpen()==false)
		{
			Server->Log("Error opening image file \""+vhdcopy_in+"\"", LL_ERROR);
			exit(4);
		}

		uint64 vhdsize=in->getSize();
		Server->Log("Image info: Size: "+PrettyPrintBytes(vhdsize),LL_INFO);
		unsigned int vhd_blocksize=in->getBlocksize();
		
		std::string vhdcopy_out=Server->getServerParameter("vhdcopy_out");
		if(vhdcopy_out.empty())
		{
			Server->Log("'vhdcopy_out' not specified. Not copying.", LL_ERROR);
			exit(5);
		}
		else
		{
			IFile *out=Server->openFile(vhdcopy_out, MODE_RW);
			if(out==NULL && vhdcopy_out!="null")
			{
				Server->Log("Couldn't open output file", LL_ERROR);
				exit(6);
			}
			else
			{
				std::string skip_s=Server->getServerParameter("skip");
				int64 skip=1024*512;
				if(!skip_s.empty())
				{
					skip=watoi64(skip_s);
				}
				else if (is_disk_mbr(vhdcopy_in + ".mbr"))
				{
					skip = 0;
				}

				Server->Log("Skipping "+convert(skip)+" bytes...", LL_INFO);
				in->Seek(skip);
				char buffer[4096];
				size_t read;
				int last_pc=0;
				int p_skip=0;
				uint64 currpos=skip;
				bool is_ok=true;

				if(out)
					out->Seek(0);

				while(currpos%vhd_blocksize!=0)
				{
					is_ok=in->Read(buffer, 512, read);
					if(read>0 && out)
					{
						_u32 rc=out->Write(buffer, (_u32)read);
						if(rc!=read)
						{
							Server->Log("Writing to output file failed", LL_ERROR);
							exit(7);
						}
					}
					currpos+=read;
				}

				if(currpos!=skip)
				{
					Server->Log("First VHD sector at "+convert(currpos), LL_INFO);
				}

				do
				{
					if(in->has_sector())
					{
						is_ok=in->Read(buffer, 4096, read);
						if(read>0 && out)
						{
							_u32 rc=out->Write(buffer, (_u32)read);
							if(rc!=read)
							{
								Server->Log("Writing to output file failed", LL_ERROR);
								exit(7);
							}
						}
						if (!is_ok && currpos + read < in->getSize())
						{
							Server->Log("Error reading from input file. " + os_last_error_str(), LL_ERROR);
						}
						currpos+=read;
					}
					else
					{
						read=4096;
						currpos+=read;
						in->Seek(currpos);
						if(out)
							out->Seek(currpos-skip);
					}
					
					++p_skip;
					if(p_skip>100)
					{
						p_skip=0;
						int pc=(int)(((float)currpos/(float)vhdsize)*100.f+0.5f);
						if(pc!=last_pc)
						{
							Server->Log(convert(pc)+"%", LL_INFO);
							last_pc=pc;
						}
					}
				}
				while( read==4096 && is_ok );

				Server->destroy(out);
				Server->Log("Copy process finished successfully.", LL_INFO);
				exit(0);
			}
		}
	}

	std::string vhdmake_in = Server->getServerParameter("vhdmake_in");
	if (!vhdmake_in.empty())
	{
		Server->Log("VHDMake.");

		std::auto_ptr<IFsFile> inFile(Server->openFile(vhdmake_in, MODE_READ));

		if (inFile.get() == NULL)
		{
			Server->Log("Error opening " + vhdmake_in + ". ", LL_ERROR);
			exit(1);
		}

		std::string vhd_out = Server->getServerParameter("vhd_out");
		IVHDFile* vhdfile = open_device_file(vhd_out, false, inFile->Size());
		if (vhdfile == NULL)
		{
			Server->Log("Error opening " + vhd_out + ". ", LL_ERROR);
			exit(1);
		}

		std::vector<char> buf(512 * 1024);

		for (int64 pos = 0, size = inFile->Size(); pos < size; pos += buf.size())
		{
			_u32 towrite = static_cast<_u32>((std::min)(static_cast<int64>(buf.size()), size - pos));
			if (inFile->Read(pos, buf.data(), towrite) != towrite)
			{
				Server->Log("Error reading from in file", LL_ERROR);
				exit(2);
			}

			if (vhdfile->Write(buf.data(), towrite) != towrite)
			{
				Server->Log("Error writing to vhd file", LL_ERROR);
				exit(2);
			}
		}

		delete vhdfile;
		Server->Log("VHDMake complete", LL_INFO);
		exit(0);
	}

	std::string vhdmake_diff_in = Server->getServerParameter("vhdmake_diff_in");
	if (!vhdmake_diff_in.empty())
	{
		Server->Log("VHDMake Diff.");

		std::auto_ptr<IFsFile> inFile(Server->openFile(vhdmake_diff_in, MODE_READ));

		if (inFile.get() == NULL)
		{
			Server->Log("Error opening " + vhdmake_diff_in + ". ", LL_ERROR);
			exit(1);
		}

		std::string vhd_out_parent = Server->getServerParameter("vhd_out_parent");

		if (vhd_out_parent.empty() || !FileExists(vhd_out_parent))
		{
			Server->Log("Error finding vhd_out_parent \"" + vhd_out_parent + "\"", LL_ERROR);
			exit(2);
		}

		std::string vhdmake_in_parent = Server->getServerParameter("vhdmake_in_parent");

		if (vhdmake_in_parent.empty() || !FileExists(vhdmake_in_parent))
		{
			Server->Log("Error finding vhdmake_in_parent \"" + vhdmake_in_parent + "\"", LL_ERROR);
			exit(2);
		}

		std::auto_ptr<IFsFile> inParentFile(Server->openFile(vhdmake_in_parent, MODE_READ));

		if (inParentFile.get() == NULL)
		{
			Server->Log("Error opening " + vhdmake_in_parent + ". ", LL_ERROR);
			exit(1);
		}

		std::string vhd_out = Server->getServerParameter("vhd_out");
		Server->deleteFile(vhd_out); //TODO: rm
		IVHDFile* vhdfile = open_device_file(vhd_out, false, inFile->Size(), vhd_out_parent);
		if (vhdfile == NULL)
		{
			Server->Log("Error opening " + vhd_out + ". ", LL_ERROR);
			exit(1);
		}

		std::vector<char> buf(512);
		std::vector<char> buf_prev(512);

		int64 written = 0;
		for (int64 pos = 0, size = inFile->Size(); pos < size; pos += buf.size())
		{
			_u32 towrite = static_cast<_u32>((std::min)(static_cast<int64>(buf.size()), size - pos));
			if (inFile->Read(pos, buf.data(), towrite) != towrite)
			{
				Server->Log("Error reading from in file", LL_ERROR);
				exit(2);
			}

			if (inParentFile->Read(pos, buf_prev.data(), towrite) != towrite)
			{
				Server->Log("Error reading from in parent file", LL_ERROR);
				exit(2);
			}

			if (memcmp(buf.data(), buf_prev.data(), towrite) == 0)
			{
				continue;
			}

			vhdfile->Seek(pos);
			if (vhdfile->Write(buf.data(), towrite) != towrite)
			{
				Server->Log("Error writing to vhd file", LL_ERROR);
				exit(2);
			}

			written += towrite;
		}

		delete vhdfile;
		Server->Log("VHDMakeDiff complete. "+PrettyPrintBytes(written)+" written.", LL_INFO);
		exit(0);
	}
	
	std::string hashfilecomp_1=Server->getServerParameter("hashfilecomp_1");
	if(!hashfilecomp_1.empty())
	{
		IFile *hf1=Server->openFile(hashfilecomp_1, MODE_READ);
		IFile *hf2=Server->openFile(Server->getServerParameter("hashfilecomp_2"), MODE_READ);
		
		if(hf1==NULL || hf2==NULL )
		{
			Server->Log("Error opening hashfile", LL_ERROR);
		}
		else
		{
			size_t h_equal=0;
			size_t h_diff=0;
			_i64 fsize=hf1->Size();
			for(_i64 p=0;p<fsize;p+=32)
			{
				char buf1[32];
				hf1->Read(buf1, 32);
				char buf2[32];
				hf2->Read(buf2, 32);
				if( memcmp(buf1, buf2, 32)==0)
				{
					++h_equal;
				}
				else
				{
					++h_diff;
				}
			}
			
			std::cout << "Hashfile analysis: " << h_equal << " equal hashes; " << h_diff << " differences " << std::endl;
		}
		
		exit(5);
	}
	
	std::string vhdinfo=Server->getServerParameter("vhdinfo");
	if(!vhdinfo.empty())
	{
		std::cout << "--VHDINFO--" << std::endl;
		VHDFile in(vhdinfo, true,0);
		if(in.isOpen()==false)
		{
			Server->Log("Error opening VHD-File \""+vhdinfo+"\"", LL_ERROR);
			exit(4);
		}

		uint64 vhdsize=in.getSize();
		float vhdsize_gb=(vhdsize/1024)/1024.f/1024.f;
		uint64 vhdsize_mb=vhdsize/1024/1024;
		std::cout << ("VHD Info: Size: "+convert(vhdsize_gb)+" GB "+convert(vhdsize_mb)+" MB") << std::endl;
		std::cout << "Blocksize: " << in.getBlocksize() << " Bytes" << std::endl;
		
		uint64 new_blocks=0;
		uint64 total_blocks=0;
		unsigned int bs=in.getBlocksize();
		for(uint64 pos=0;pos<vhdsize;pos+=bs)
		{
			in.Seek(pos);
			if(in.this_has_sector())
			{
				++new_blocks;
			}
			++total_blocks;
		}
		
		std::cout << "Blocks: " << new_blocks << "/" << total_blocks << std::endl;
		exit(3);
	}

	std::string image_verify=Server->getServerParameter("image_verify");
	if(!image_verify.empty())
	{
		std::auto_ptr<IVHDFile> in(open_device_file(image_verify));

		if(in.get()==NULL || in->isOpen()==false)
		{
			Server->Log("Error opening Image-File \""+image_verify+"\"", LL_ERROR);
			exit(4);
		}

		std::string s_hashfile=Server->getServerParameter("hashfile");
		bool has_hashfile=true;
		if(s_hashfile.empty())
		{
			has_hashfile=false;
			s_hashfile=image_verify+".hash";
		}

		IFile *hashfile=Server->openFile(s_hashfile, MODE_READ);
		if(hashfile==NULL)
		{
			Server->Log("Error opening hashfile");
			exit(5);
		}

		bool verify_all = Server->getServerParameter("verify_all")=="true";
		
		if(verify_all)
		{
			Server->Log("Verifying empty blocks");
		}
		
		const int64 vhd_blocksize=(1024*1024)/2;
		int skip=1024*512;
		std::string s_verify_skip = Server->getServerParameter("verify_skip");
		if (!s_verify_skip.empty())
		{
			skip = watoi(s_verify_skip);
		}

		in->Seek(skip);
		uint64 currpos=skip;
		uint64 size=in->getSize();
		sha256_ctx ctx;
		sha256_init(&ctx);
		char buf[512];
		int diff=0;
		int diff_w=0;
		size_t ok_blocks=0;
		int last_pc=0;
		unsigned char dig_z[32];
		bool has_dig_z=false;
		for(;currpos<size;currpos+=vhd_blocksize)
		{
			in->Seek(currpos);
			bool has_sector=verify_all || in->this_has_sector(vhd_blocksize);

			if(!has_sector && !has_dig_z)
			{
				for(unsigned int i=0;i<vhd_blocksize;i+=512)
				{
					size_t read;
					in->Read(buf, 512, read);
					sha256_update(&ctx, (unsigned char*)buf, 512);
				}
				sha256_final(&ctx, dig_z);
				sha256_init(&ctx);
				has_dig_z=true;
			}
			unsigned char dig_r[32];
			unsigned char dig_f[32];

			if(has_sector)
			{
				for(unsigned int i=0;i<vhd_blocksize && currpos+i<size;i+=512)
				{
					size_t read;
					in->Read(buf, 512, read);
					sha256_update(&ctx, (unsigned char*)buf, 512);
				}
				
				_u32 dr=hashfile->Read((char*)dig_f, 32);
				if( dr!=32 )
				{
					Server->Log("Could not read hash from file", LL_ERROR);
				}
				sha256_final(&ctx, dig_r);
				sha256_init(&ctx);
			}
			else
			{
				hashfile->Read((char*)dig_f, 32);
				memcpy(dig_r, dig_z, 32);
			}

			if(memcmp(dig_r, dig_f, 32)!=0)
			{
				++diff;
				Server->Log("Different blocks: "+convert(diff)+" at pos "+convert(currpos)+" has_sector="+convert(has_sector));
			}
			else if(has_sector && has_hashfile)
			{
				++diff_w;
				Server->Log("Wrong difference: "+convert(diff_w)+" at pos "+convert(currpos));
			}
			else
			{
				++ok_blocks;
			}
		
			int pc=(int)((float)((float)currpos/(float)size)*100.f+0.5f);
			if(pc!=last_pc)
			{
				last_pc=pc;
				Server->Log("Checking hashfile: "+convert(pc)+"%");
			}
			
		}
		if(diff==0)
		{
			Server->Log("Hashfile does match");
		}
		Server->Log("Blocks with correct hash: "+convert(ok_blocks));
		Server->Log("Different blocks: "+convert(diff));
		Server->Log("Wrong differences: "+convert(diff_w));
		exit(diff==0?0:7);
	}

	std::string device_verify=Server->getServerParameter("device_verify");
	if(!device_verify.empty())
	{
		std::auto_ptr<IVHDFile> in(open_device_file(device_verify));

		if(in.get()==NULL || in->isOpen()==false)
		{
			Server->Log("Error opening Image-File \""+device_verify+"\"", LL_ERROR);
			exit(4);
		}

		int skip=1024*512;
		FileWrapper wrapper(in.get(), skip);
		FSNTFS fs(&wrapper, IFSImageFactory::EReadaheadMode_None, false, NULL);
		if(fs.hasError())
		{
			Server->Log("Error opening device file", LL_ERROR);
			exit(3);
		}

		PrintInfo(&fs);

		std::string s_hashfile=Server->getServerParameter("hash_file");
		if(s_hashfile.empty())
		{
			s_hashfile = device_verify+".hash";
		}

		IFile *hashfile=Server->openFile(s_hashfile, MODE_READ);
		if(hashfile==NULL)
		{
			Server->Log("Error opening hashfile "+s_hashfile);
			exit(7);
		}

		unsigned int ntfs_blocksize=(unsigned int)fs.getBlocksize();
		unsigned int vhd_sectorsize=(1024*1024)/2;

		uint64 currpos=0;
		uint64 size=fs.getSize();
		sha256_ctx ctx;
		sha256_init(&ctx);
		int diff=0;
		int last_pc=0;
		int mixed=0;
		std::vector<char> zerobuf;
		zerobuf.resize(ntfs_blocksize);
		memset(&zerobuf[0], 0, ntfs_blocksize);

		for(;currpos<size;currpos+=ntfs_blocksize)
		{
			bool has_block=fs.hasBlock(currpos/ntfs_blocksize);

			if(has_block)
			{
				fs_buffer buf(&fs, fs.readBlock(currpos/ntfs_blocksize));

				if(buf.get()==NULL)
				{
					Server->Log("Could not read block "+convert(currpos/ntfs_blocksize), LL_ERROR);
				}
				else
				{
					sha256_update(&ctx, (unsigned char*)buf.get(), ntfs_blocksize);
				}
				mixed = mixed | 1;
			}
			else
			{
				sha256_update(&ctx, (unsigned char*)&zerobuf[0], ntfs_blocksize);

				mixed = mixed | 2;
			}

			if( (currpos+ntfs_blocksize)%vhd_sectorsize==0 )
			{
				unsigned char dig_r[32];
				unsigned char dig_f[32];

				_u32 dr=hashfile->Read((char*)dig_f, 32);
				if( dr!=32 )
				{
					Server->Log("Could not read hash from file", LL_ERROR);
				}

				sha256_final(&ctx, dig_r);
				sha256_init(&ctx);

				if(memcmp(dig_r, dig_f, 32)!=0 && mixed!=2)
				{
					++diff;
					Server->Log("Different blocks: "+convert(diff)+" at pos "+convert(currpos)+" mixed = "+
						(mixed==3? "true":"false")+" ("+convert(mixed)+")" );
				}

				mixed=0;
			}		
		
			int pc=(int)((float)((float)currpos/(float)size)*100.f+0.5f);
			if(pc!=last_pc)
			{
				last_pc=pc;
				Server->Log("Checking device hashsums: "+convert(pc)+"%");
			}
			
		}
		if(diff>0)
		{
			Server->Log("Device does not match hash file");
		}
		Server->Log("Different blocks: "+convert(diff));
		exit(7);
	}

	std::string vhd_cmp=Server->getServerParameter("vhd_cmp");
	if(!vhd_cmp.empty())
	{
		VHDFile in(vhd_cmp, true,0);
		if(in.isOpen()==false)
		{
			Server->Log("Error opening VHD-File \""+vhd_cmp+"\"", LL_ERROR);
			exit(4);
		}

		std::string other=Server->getServerParameter("other");
		VHDFile other_in(other, true,0);
		if(other_in.isOpen()==false)
		{
			Server->Log("Error opening VHD-File \""+other+"\"", LL_ERROR);
			exit(4);
		}

		unsigned int blocksize=in.getBlocksize();
		int skip=1024*512;
		in.Seek(skip);
		other_in.Seek(skip);
		uint64 currpos=skip;
		uint64 size=(std::min)(in.getSize(), other_in.getSize());

		char buf1[512];
		char buf2[512];
		int diff=0;
		int last_pc=0;

		for(;currpos<size;currpos+=blocksize)
		{
			in.Seek(currpos);
			other_in.Seek(currpos);
			bool has_sector=in.this_has_sector() || other_in.this_has_sector();

			if(in.this_has_sector() && !other_in.this_has_sector())
			{
				Server->Log("Sector only in file 1 at pos "+convert(currpos));
			}
			if(!in.this_has_sector() && other_in.this_has_sector())
			{
				Server->Log("Sector only in file 2 at pos "+convert(currpos));
			}

			if(has_sector)
			{
				bool hdiff=false;
				for(unsigned int i=0;i<blocksize;i+=512)
				{
					size_t read;
					in.Read(buf1, 512, read);
					other_in.Read(buf2, 512, read);
					int mr=memcmp(buf1, buf2, 512);
					if(mr!=0)
					{
						int n=0;
						for(size_t i=0;i<512;++i)
						{
							if(buf1[i]!=buf2[i])
							{
								++n;
							}
						}
						if(n==2)
						{
							NTFSFileRecord *fr=(NTFSFileRecord*)buf1;
							if(fr->magic[0]=='F' && fr->magic[1]=='I' && fr->magic[2]=='L' && fr->magic[3]=='E' )
							{
								MFTAttribute attr;
								attr.length=fr->attribute_offset;
								int pos=0;
								do
								{
									pos+=attr.length;
									memcpy((char*)&attr, buf1+pos, sizeof(MFTAttribute) );
									if(attr.type==0x30 && attr.nonresident==0) //FILENAME
									{
										MFTAttributeFilename fn;
										memcpy((char*)&fn, buf1+pos+attr.attribute_offset, sizeof(MFTAttributeFilename) );
										std::string fn_uc;
										fn_uc.resize(fn.filename_length*2);
										memcpy(&fn_uc[0], buf1+pos+attr.attribute_offset+sizeof(MFTAttributeFilename), fn.filename_length*2);
										Server->Log("Filename="+Server->ConvertFromUTF16(fn_uc) , LL_DEBUG);
									}
									Server->Log("Attribute Type: "+convert(attr.type)+" nonresident="+convert(attr.nonresident)+" length="+convert(attr.length), LL_DEBUG);
								}while( attr.type!=0xFFFFFFFF && attr.type!=0x80);
							}

							for(size_t i=0;i<512;++i)
							{
								if(buf1[i]!=buf2[i])
								{
									Server->Log("Position "+convert(i)+": "+convert((int)buf1[i])+"<->"+convert((int)buf2[i]));
								}
							}
						}
						hdiff=true;
						break;
					}
				}
				
				if(hdiff)
				{
					++diff;
					Server->Log("Different blocks: "+convert(diff)+" at pos "+convert(currpos));
				}
			}
		
			int pc=(int)((float)((float)currpos/(float)size)*100.f+0.5f);
			if(pc!=last_pc)
			{
				last_pc=pc;
				Server->Log("Checking hashfile: "+convert(pc)+"%");
			}
			
		}
		Server->Log("Different blocks: "+convert(diff));
		exit(7);
	}

	std::string vhd_fixmftmirr=Server->getServerParameter("vhd_checkmftmirr");
	if(!vhd_fixmftmirr.empty())
	{
		VHDFile vhd(vhd_fixmftmirr, false, 0);
		vhd.addVolumeOffset(1024*512);

		if(vhd.isOpen()==false)
		{
			Server->Log("Could not open VHD file", LL_ERROR);
			exit(7);
		}

		if(Server->getServerParameter("fix")!="true")
		{
			FSNTFS fs(&vhd, IFSImageFactory::EReadaheadMode_None, false, NULL);
			if(fs.hasError())
			{
				Server->Log("NTFS filesystem has errors", LL_ERROR);
			}
			exit(7);
		}
		else
		{
			FSNTFS fs(&vhd, IFSImageFactory::EReadaheadMode_None, false, NULL);
			if(fs.hasError())
			{
				Server->Log("NTFS filesystem has errors", LL_ERROR);
			}
			exit(7);
		}
		exit(0);
	}

#ifdef _DEBUG
	std::string fibmap_test_fn = Server->getServerParameter("fibmap_test");
	if (!fibmap_test_fn.empty())
	{
#ifdef __linux__
		fibmap_test(fibmap_test_fn, Server->getServerParameter("bitmap_source"));
#endif
		exit(0);
	}
#endif

#ifdef _WIN32
	std::string disk_scrub = Server->getServerParameter("disk_scrub");
	if (!disk_scrub.empty())
	{
		if (disk_scrub == "SelectViaGUI")
		{
			std::string disk_path = select_dir_via_dialog("Please select the disk to scrub");
			if (disk_path.empty())
			{
				Server->Log("No disk selected", LL_ERROR);
				exit(1);
			}
			disk_scrub = disk_path;
		}

		if (disk_scrub.size() > 2
			&& isletter(disk_scrub[0])
			&& disk_scrub[1] == ':'
			&& disk_scrub[2] == '\\')
		{
			disk_scrub = disk_scrub.substr(0, 1);
		}
		else if (disk_scrub.size() == 2
			&& isletter(disk_scrub[0])
			&& disk_scrub[1] == ':')
		{
			disk_scrub = disk_scrub.substr(0, 1);
		}
		else if (!(disk_scrub.size() == 1
			&& isletter(disk_scrub[0])))
		{
			Server->Log("Disk not specified correctly: " + disk_scrub, LL_ERROR);
			exit(2);
		}

		FSNTFSWIN fs("\\\\?\\" + disk_scrub + ":", IFSImageFactory::EReadaheadMode_Overlapped,
			false, NULL);

		if (fs.hasError())
		{
			Server->Log("Error opening volume " + disk_scrub, LL_ERROR);
			exit(5);
		}

		Server->Log("Scrubbing volume " + disk_scrub + " size " + PrettyPrintBytes(fs.getSize())
			+" used "+PrettyPrintBytes(fs.calculateUsedSpace()));

		int64 drivesize = fs.getSize();
		int64 blocksize = fs.getBlocksize();
		int pc = -1;
		std::vector<int64> error_blocks;
		int64 n_blocks = drivesize / blocksize;
		for (int64 i = 0, blocks = n_blocks; i < blocks; ++i)
		{
			bool has_error = false;
			IFilesystem::IFsBuffer* buf = fs.readBlock(i, &has_error);

			if (has_error)
			{
				Server->Log("Block " + convert(i) + " has read error", LL_ERROR);
				error_blocks.push_back(i);
			}

			if (buf != NULL)
				fs.releaseBuffer(buf);

			int curr_pc = static_cast<int>((i * 100) / n_blocks);
			if (curr_pc != pc)
			{
				Server->Log("Reading volume. " + convert(curr_pc) + "% finished");
				pc = curr_pc;
			}
		}

		fs.readaheadSetMaxNBuffers(1);

		Server->Log("Re-reading blocks with errors with smaller block size (4096 bytes)...");

		size_t err_num = 0;
		size_t total_errs = error_blocks.size();
		for (size_t i = 0; i < error_blocks.size();)
		{
			int64 pos = error_blocks[i];
			Server->Log("Error block position " +convert(pos)+" error "+ convert(err_num) + "/" + convert(total_errs));
			
			bool has_error = false;
			IFilesystem::IFsBuffer* buf = fs.readBlock(pos, &has_error);

			if (has_error)
			{
				Server->Log("Block " + convert(pos) + " has read error", LL_ERROR);
				++i;
			}
			else
			{
				Server->Log("Block " + convert(pos) + " is ok", LL_ERROR);
				error_blocks.erase(error_blocks.begin() + i);
			}

			if (buf != NULL)
				fs.releaseBuffer(buf);
		}

		if (!error_blocks.empty())
		{
			Server->Log("Volume has "+convert(error_blocks.size())+" read errors", LL_INFO);

			std::cout << "Search through all file extents to find out which files are damaged? Y/n" << std::endl;
			char ch;
			std::cin >> ch;

			if (ch != 'n'
				&& ch != 'N')
			{
				fs.logFileBlocks("\\\\?\\" + disk_scrub + ":\\", error_blocks);
			}

			std::cout << "Overwrite damaged blocks with zeros? y/N" << std::endl;
			ch = 0;
			std::cin >> ch;

			if (ch == 'Y'
				|| ch == 'y')
			{
				HANDLE hDev = CreateFileW(Server->ConvertToWchar("\\\\?\\" + disk_scrub+":").c_str(), GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, NULL, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL | FILE_FLAG_NO_BUFFERING, NULL);
				if (hDev == INVALID_HANDLE_VALUE)
				{
					Server->Log("Error opening device. Last error: "+convert((int64)GetLastError()), LL_ERROR);
					exit(3);
				}

				std::vector<char> buf;
				buf.resize(fs.getBlocksize());

				IFsFile* vol = Server->openFileFromHandle(hDev, disk_scrub);

				for (size_t i = 0; i < error_blocks.size(); ++i)
				{
					Server->Log("Zeroing sector of volume " + disk_scrub + " at position " + convert(error_blocks[i] * fs.getBlocksize())+"...");
					_u32 rc = vol->Write(error_blocks[i] * fs.getBlocksize(),
						buf.data(), static_cast<_u32>(buf.size()));

					if (rc != buf.size())
					{
						Server->Log("Error writing to volume " + disk_scrub + " at position " + convert(error_blocks[i] * fs.getBlocksize()) +
							". Last error: " + convert((int64)GetLastError()), LL_ERROR);
					}
				}

				Server->Log("Zeroing complete.");
			}
		}
		else
		{
			Server->Log("Volume scrub completed. No errors detected.");
		}

		exit(0);
	}
#endif //_WIN32

	std::string nbd_serve = Server->getServerParameter("nbd_serve");
	if (!nbd_serve.empty())
	{
		IFile* backing_file = Server->openFile(nbd_serve, MODE_RW);
		if (backing_file == NULL)
		{
			Server->Log("Cannot open file \""+nbd_serve+"\" to serve via NBD. "+os_last_error_str(), LL_ERROR);
			exit(1);
		}

		unsigned short port = 10809;
		std::string s_port = Server->getServerParameter("nbd_port");
		if (!s_port.empty())
		{
			port = static_cast<unsigned short>(watoi(s_port));
		}

		IServer::BindTarget bind_target = IServer::BindTarget_All;
		if (Server->getServerParameter("nbd_localhost_only") == "1")
		{
			bind_target = IServer::BindTarget_Localhost;
		}

		std::string service_name = "NBD";
		std::string endpoint = "port " + convert(port);
		std::string unix_socket = Server->getServerParameter("nbd_unix_socket");
		if (!unix_socket.empty())
		{
			bind_target = IServer::BindTarget_UnixSocket;
			service_name = unix_socket;
			endpoint = "unix socket " + unix_socket;
		}

		Server->Log("Serving \"" + nbd_serve + "\" (" + PrettyPrintBytes(backing_file->Size()) + ") via NBD on " + endpoint);

		if (!Server->StartCustomStreamService(new NbdService(backing_file), service_name, port, -1, bind_target))
		{
			Server->Log("Error starting NBD server on " + endpoint, LL_ERROR);
			exit(1);
		}

#ifndef _WIN32
		signal(SIGINT, nbd_serve_stop_handler);
		signal(SIGTERM, nbd_serve_stop_handler);
#endif

		while (!nbd_serve_stop)
		{
			Server->wait(500);
		}

		Server->Log("Stopping NBD server");
		backing_file->Sync();
		if (!unix_socket.empty())
		{
			Server->deleteFile(unix_socket);
		}
		exit(0);
	}

	imagepluginmgr=new CImagePluginMgr;

	Server->RegisterPluginThreadsafeModel( imagepluginmgr, "fsimageplugin");

#ifndef STATIC_PLUGIN
	Server->Log("Loaded -fsimageplugin- plugin", LL_INFO);
#endif
}

DLLEXPORT void UnloadActions(void)
{
	
}

#ifdef STATIC_PLUGIN
namespace
{
	static RegisterPluginHelper register_plugin(LoadActions, UnloadActions, 0);
}
#endif
