import { runR2ConnectionTest } from '../src/services/r2ConnectionTest.service.js';

async function main() {
  try {
    const results = await runR2ConnectionTest();
    console.log(JSON.stringify({ success: true, ...results }, null, 2));

    const allPassed =
      results.steps.headBucket?.passed === true &&
      results.steps.putObject?.passed === true &&
      results.steps.headObject?.passed === true &&
      results.steps.deleteObject?.passed === true &&
      results.steps.confirmDeleted?.deletedConfirmed === true;

    if (!allPassed) {
      process.exitCode = 1;
    }
  } catch (err) {
    // Sanitized error output — never print credentials or raw config
    console.error(
      JSON.stringify(
        {
          success: false,
          errorName: err?.name || 'Error',
          errorCode: err?.Code || err?.code || null,
          httpStatusCode: err?.$metadata?.httpStatusCode ?? null,
          message: err?.message || 'Cloudflare R2 connectivity test failed.',
        },
        null,
        2,
      ),
    );
    process.exitCode = 1;
  }
}

main();
