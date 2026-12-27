import {
  DeleteObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { getR2BucketName, getR2Client } from '../config/cloudflare.js';

export const R2_TEST_OBJECT_KEY = 'system-tests/r2-connection-test.txt';

function assertSafeTestKey(key) {
  if (key !== R2_TEST_OBJECT_KEY) {
    throw new Error(
      `Refusing to run test operation against non-test key. Only "${R2_TEST_OBJECT_KEY}" is permitted.`,
    );
  }
}

/**
 * Step 1: Verify bucket connectivity and permissions using HeadBucketCommand.
 */
export async function testBucketConnectivity() {
  const client = getR2Client();
  const bucket = getR2BucketName();

  const response = await client.send(
    new HeadBucketCommand({
      Bucket: bucket,
    }),
  );

  return {
    passed: true,
    bucket,
    httpStatusCode: response.$metadata?.httpStatusCode ?? null,
    requestId: response.$metadata?.requestId ?? null,
  };
}

/**
 * Step 2: Upload a small temporary text object strictly at system-tests/r2-connection-test.txt.
 */
export async function uploadTemporaryTestObject(key = R2_TEST_OBJECT_KEY) {
  assertSafeTestKey(key);
  const client = getR2Client();
  const bucket = getR2BucketName();
  const body = `SALASAR Studio Cloudflare R2 connectivity check @ ${new Date().toISOString()}\n`;

  const response = await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: 'text/plain; charset=utf-8',
    }),
  );

  return {
    passed: true,
    bucket,
    key,
    bytesWritten: Buffer.byteLength(body, 'utf8'),
    etag: response.ETag ?? null,
    httpStatusCode: response.$metadata?.httpStatusCode ?? null,
  };
}

/**
 * Step 3: Verify the temporary test object exists using HeadObjectCommand.
 */
export async function verifyTemporaryTestObject(key = R2_TEST_OBJECT_KEY) {
  assertSafeTestKey(key);
  const client = getR2Client();
  const bucket = getR2BucketName();

  const response = await client.send(
    new HeadObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );

  return {
    passed: true,
    bucket,
    key,
    contentLength: response.ContentLength ?? null,
    contentType: response.ContentType ?? null,
    etag: response.ETag ?? null,
    lastModified: response.LastModified ? response.LastModified.toISOString() : null,
    httpStatusCode: response.$metadata?.httpStatusCode ?? null,
  };
}

/**
 * Step 4: Delete ONLY the temporary test object using DeleteObjectCommand.
 */
export async function deleteTemporaryTestObject(key = R2_TEST_OBJECT_KEY) {
  assertSafeTestKey(key);
  const client = getR2Client();
  const bucket = getR2BucketName();

  const response = await client.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );

  return {
    passed: true,
    bucket,
    key,
    httpStatusCode: response.$metadata?.httpStatusCode ?? null,
  };
}

/**
 * Confirms the temporary test object no longer exists after deletion (expects 404 / NotFound).
 */
export async function confirmTemporaryTestObjectDeleted(key = R2_TEST_OBJECT_KEY) {
  assertSafeTestKey(key);
  const client = getR2Client();
  const bucket = getR2BucketName();

  try {
    await client.send(
      new HeadObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );
    return {
      deletedConfirmed: false,
      httpStatusCode: 200,
    };
  } catch (err) {
    const status = err?.$metadata?.httpStatusCode ?? null;
    const errorName = err?.name ?? '';
    if (status === 404 || errorName === 'NotFound' || errorName === 'NoSuchKey') {
      return {
        deletedConfirmed: true,
        httpStatusCode: status ?? 404,
      };
    }
    throw err;
  }
}

/**
 * Executes the full non-destructive 4-step Cloudflare R2 verification flow.
 * Guarantees cleanup of the temporary test object if upload succeeded.
 */
export async function runR2ConnectionTest() {
  const results = {
    bucket: getR2BucketName(),
    testKey: R2_TEST_OBJECT_KEY,
    steps: {
      headBucket: null,
      putObject: null,
      headObject: null,
      deleteObject: null,
      confirmDeleted: null,
    },
  };

  let uploaded = false;

  try {
    results.steps.headBucket = await testBucketConnectivity();

    results.steps.putObject = await uploadTemporaryTestObject(R2_TEST_OBJECT_KEY);
    uploaded = true;

    results.steps.headObject = await verifyTemporaryTestObject(R2_TEST_OBJECT_KEY);
  } finally {
    if (uploaded) {
      results.steps.deleteObject = await deleteTemporaryTestObject(R2_TEST_OBJECT_KEY);
      results.steps.confirmDeleted = await confirmTemporaryTestObjectDeleted(R2_TEST_OBJECT_KEY);
    }
  }

  return results;
}
