import {
  classifyDatabaseError,
  closeDatabasePool,
  diagnoseDatabaseHostDns,
  testDatabaseConnection,
} from '../src/config/database.js';

async function main() {
  try {
    const dnsCheck = await diagnoseDatabaseHostDns();
    if (!dnsCheck.resolved) {
      console.error(
        JSON.stringify(
          {
            success: false,
            failureCategory: 'DNS_RESOLUTION_FAILED',
            hostname: dnsCheck.hostname,
            isPooler: dnsCheck.isPooler,
            errorCode: dnsCheck.errorCode,
            message: dnsCheck.message,
          },
          null,
          2,
        ),
      );
      process.exitCode = 1;
      return;
    }

    const result = await testDatabaseConnection();
    console.log(JSON.stringify({ success: true, dns: dnsCheck, ...result }, null, 2));
    if (!result.passed) {
      process.exitCode = 1;
    }
  } catch (err) {
    const classified = classifyDatabaseError(err);
    console.error(
      JSON.stringify(
        {
          success: false,
          failureCategory: classified.category,
          hostname: classified.hostname,
          isPooler: classified.isPooler,
          errorName: err?.name || 'Error',
          errorCode: classified.code,
          message: classified.message,
        },
        null,
        2,
      ),
    );
    process.exitCode = 1;
  } finally {
    await closeDatabasePool();
  }
}

main();
