import { Injectable } from '@nestjs/common';
import { StorageAdapter } from './storage.adapter';

@Injectable()
export class MockStorageAdapter implements StorageAdapter {
  async upload(key: string, buffer: Buffer, mimeType: string): Promise<string> {
    console.log(
      `[MOCK] Would upload ${key} (${buffer.length} bytes) ${mimeType}`,
    );
    return key;
  }

  async getSignedUrl(key: string, expiresInSeconds: number): Promise<string> {
    return `http://localhost:9000/mock/${key}?expires=${expiresInSeconds}`;
  }

  async delete(key: string): Promise<void> {
    console.log(`[MOCK] Would delete ${key}`);
  }
}
