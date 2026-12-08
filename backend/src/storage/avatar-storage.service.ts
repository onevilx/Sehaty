import {
  BadRequestException,
  Injectable,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { Client } from 'minio';

const AVATAR_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;

export interface StoredAvatar {
  objectName: string;
  url: string;
}

@Injectable()
export class AvatarStorageService
  implements OnModuleInit
{
  private readonly client: Client;
  private readonly bucketName: string;
  private readonly publicBaseUrl: string;
  private readonly region: string;

  constructor(
    private readonly configService: ConfigService,
  ) {
    const endpoint = new URL(
      this.configService.getOrThrow<string>(
        'MINIO_ENDPOINT',
      ),
    );

    if (
      endpoint.protocol !== 'http:' &&
      endpoint.protocol !== 'https:'
    ) {
      throw new Error(
        'MINIO_ENDPOINT must use HTTP or HTTPS',
      );
    }

    this.bucketName =
      this.configService.getOrThrow<string>(
        'MINIO_AVATAR_BUCKET',
      );

    this.publicBaseUrl =
      this.configService
        .getOrThrow<string>('MINIO_PUBLIC_URL')
        .replace(/\/$/, '');

    this.region =
      this.configService.get<string>(
        'MINIO_REGION',
      ) ?? 'us-east-1';

    this.client = new Client({
      endPoint: endpoint.hostname,
      port: endpoint.port
        ? Number(endpoint.port)
        : endpoint.protocol === 'https:'
          ? 443
          : 80,
      useSSL: endpoint.protocol === 'https:',
      accessKey:
        this.configService.getOrThrow<string>(
          'MINIO_ROOT_USER',
        ),
      secretKey:
        this.configService.getOrThrow<string>(
          'MINIO_ROOT_PASSWORD',
        ),
      region: this.region,
    });
  }

  async onModuleInit(): Promise<void> {
    const bucketExists =
      await this.client.bucketExists(
        this.bucketName,
      );

    if (!bucketExists) {
      await this.client.makeBucket(
        this.bucketName,
        this.region,
      );
    }

    await this.configurePublicReadPolicy();
  }

  async uploadAvatar(
    userId: string,
    buffer: Buffer,
    mimeType: string,
  ): Promise<StoredAvatar> {
    const extension =
      AVATAR_EXTENSIONS[
        mimeType as keyof typeof AVATAR_EXTENSIONS
      ];

    if (!extension) {
      throw new BadRequestException(
        'Unsupported avatar file type',
      );
    }

    const objectName =
      `${userId}/${randomUUID()}.${extension}`;

    await this.client.putObject(
      this.bucketName,
      objectName,
      buffer,
      buffer.length,
      {
        'Content-Type': mimeType,
        'Cache-Control':
          'public, max-age=31536000, immutable',
      },
    );

    return {
      objectName,
      url: this.buildPublicUrl(objectName),
    };
  }

  async deleteAvatarByUrl(
    avatarUrl: string | null,
  ): Promise<void> {
    if (!avatarUrl) {
      return;
    }

    const objectName =
      this.getObjectNameFromUrl(avatarUrl);

    if (!objectName) {
      return;
    }

    await this.client.removeObject(
      this.bucketName,
      objectName,
    );
  }

  private buildPublicUrl(
    objectName: string,
  ): string {
    const encodedObjectName = objectName
      .split('/')
      .map(encodeURIComponent)
      .join('/');

    return (
      `${this.publicBaseUrl}/` +
      `${this.bucketName}/${encodedObjectName}`
    );
  }

  private getObjectNameFromUrl(
    avatarUrl: string,
  ): string | null {
    const expectedPrefix =
      `${this.publicBaseUrl}/` +
      `${this.bucketName}/`;

    if (!avatarUrl.startsWith(expectedPrefix)) {
      return null;
    }

    const encodedObjectName =
      avatarUrl.slice(expectedPrefix.length);

    if (!encodedObjectName) {
      return null;
    }

    try {
      return encodedObjectName
        .split('/')
        .map(decodeURIComponent)
        .join('/');
    } catch {
      return null;
    }
  }

  private async configurePublicReadPolicy():
    Promise<void> {
    const policy = {
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: {
            AWS: ['*'],
          },
          Action: ['s3:GetObject'],
          Resource: [
            `arn:aws:s3:::${this.bucketName}/*`,
          ],
        },
      ],
    };

    await this.client.setBucketPolicy(
      this.bucketName,
      JSON.stringify(policy),
    );
  }
}