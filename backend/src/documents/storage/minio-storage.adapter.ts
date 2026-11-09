import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from 'minio';
import type { StorageAdapter } from './storage.adapter';

@Injectable()
export class MinioStorageAdapter implements StorageAdapter {
  private readonly client: Client;
  private readonly signingClient: Client;
  private readonly bucket: string;
  private readonly region: string;
  private bucketReady?: Promise<void>;

  constructor(config: ConfigService) {
    const internal = new URL(
      config.get<string>('MINIO_ENDPOINT') ?? 'http://localhost:9000',
    );
    const publicUrl = new URL(
      config.get<string>('MINIO_PUBLIC_URL') ?? 'http://localhost:9000',
    );
    this.bucket = config.get<string>('MINIO_BUCKET') ?? 'sihaty-documents';
    this.region = config.get<string>('MINIO_REGION') ?? 'us-east-1';
    const credentials = {
      accessKey: config.getOrThrow<string>('MINIO_ROOT_USER'),
      secretKey: config.getOrThrow<string>('MINIO_ROOT_PASSWORD'),
      region: this.region,
    };
    const options = (url: URL) => ({
      ...credentials,
      endPoint: url.hostname,
      port: Number(url.port || (url.protocol === 'https:' ? 443 : 80)),
      useSSL: url.protocol === 'https:',
    });
    this.client = new Client(options(internal));
    // Signing uses the browser's hostname; explicit region avoids network lookup.
    this.signingClient = new Client(options(publicUrl));
  }

  private async ensureBucket() {
    this.bucketReady ??= (async () => {
      if (!(await this.client.bucketExists(this.bucket))) {
        try {
          // New buckets are private: no anonymous/public bucket policy is set.
          await this.client.makeBucket(this.bucket, this.region);
        } catch (error) {
          if ((error as { code?: string }).code !== 'BucketAlreadyOwnedByYou')
            throw error;
        }
      }
    })();
    try {
      await this.bucketReady;
    } catch {
      this.bucketReady = undefined;
      throw new ServiceUnavailableException('Document storage is unavailable');
    }
  }

  async upload(key: string, buffer: Buffer, mimeType: string): Promise<string> {
    await this.ensureBucket();
    try {
      await this.client.putObject(this.bucket, key, buffer, buffer.length, {
        'Content-Type': mimeType,
      });
      return key;
    } catch {
      throw new ServiceUnavailableException('Document upload failed');
    }
  }

  async getSignedUrl(key: string, expiresInSeconds: number): Promise<string> {
    try {
      return await this.signingClient.presignedGetObject(
        this.bucket,
        key,
        expiresInSeconds,
      );
    } catch {
      throw new ServiceUnavailableException('Document preview is unavailable');
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await this.client.removeObject(this.bucket, key);
    } catch {
      throw new ServiceUnavailableException(
        'Document deletion failed; retry later',
      );
    }
  }
}
