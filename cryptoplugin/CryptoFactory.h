#include "ICryptoFactory.h"

class CryptoFactory : public ICryptoFactory
{
public:
	virtual IAESEncryption* createAESEncryption(const std::string &password);
	virtual IAESDecryption* createAESDecryption(const std::string &password);
	virtual IAESEncryption* createAESEncryptionNoDerivation(const std::string &password);
	virtual IAESDecryption* createAESDecryptionNoDerivation(const std::string &password);
	virtual IAESGCMEncryption* createAESGCMEncryption(const std::string &password);
	virtual IAESGCMDecryption* createAESGCMDecryption(const std::string &password);
	virtual IAESGCMEncryption* createAESGCMEncryptionNoDerivation(const std::string &password);
	virtual IAESGCMDecryption* createAESGCMDecryptionNoDerivation(const std::string &password);
	virtual IZlibCompression* createZlibCompression(int compression_level);
	virtual IZlibDecompression* createZlibDecompression(void);
	virtual bool generatePrivatePublicKeyPair(const std::string &keybasename);
	virtual bool generatePrivatePublicKeyPairDSA(const std::string &keybasename);
	virtual bool signFile(const std::string &keyfilename, const std::string &filename, const std::string &sigfilename);
	virtual bool signFileDSA(const std::string &keyfilename, const std::string &filename, const std::string &sigfilename);
	virtual bool signData(const std::string &pubkey, const std::string &data, std::string &signature);
	virtual bool signDataDSA(const std::string &pubkey, const std::string &data, std::string &signature);
	virtual bool verifyFile(const std::string &keyfilename, const std::string &filename, const std::string &sigfilename);
	virtual bool verifyData(const std::string &pubkey, const std::string &data, const std::string &signature);
	virtual bool verifyDataDSA(const std::string &pubkey, const std::string &data, const std::string &signature);
	virtual std::string generatePasswordHash(const std::string &password, const std::string &salt, size_t iterations=10000);
	virtual std::string generateBinaryPasswordHash(const std::string &password, const std::string &salt, size_t iterations=10000);
	virtual std::string encryptAuthenticatedAES(const std::string& data, const std::string &password, size_t iterations=20000);
	virtual std::string decryptAuthenticatedAES(const std::string& data, const std::string &password, size_t iterations=20000);
	virtual IECDHKeyExchange* createECDHKeyExchange();
	virtual std::string sha1Binary(const std::string& data);
	virtual std::string sha256Binary(const std::string& data);
	virtual std::string performProofOfWork(const std::string &challenge, unsigned int difficulty);
	virtual bool verifyProofOfWork(const std::string &challenge, const std::string &proof, unsigned int difficulty);
	virtual bool convertOpenSslSig(const std::string& pubkeyFn, const std::string& sigFn, const std::string& outFn) override;
	virtual bool constantTimeCompare(const std::string& a, const std::string& b) override;
	
};