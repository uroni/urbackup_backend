#include <string>

class IDatabase;

int cleanup_cmd(void);
int64 cleanup_amount(std::string cleanup_pc, int64 total_space);
int remove_unknown(void);
int cleanup_database(void);
int defrag_database(void);