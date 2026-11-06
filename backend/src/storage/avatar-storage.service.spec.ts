import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from 'minio';
import { AvatarStorageService } from './avatar-storage.service';

jest.mock('minio', () => ({
  Client: jest.fn(),
}));

describe('AvatarStorageService', () => {
  const minioClient = {
    bucketExists: jest.fn(),
    makeBucket: jest.fn(),
    setBucketPolicy: jest.fn(),
    putObject: jest.fn(),
    removeObject: jest.fn(),
  };

  const configuration: Record<string, string> = {
    MINIO_ENDPOINT: 'http://minio:9000',
    MINIO_PUBLIC_URL: 'http://localhost:9000',
    MINIO_ROOT_USER: 'minioadmin',
    MINIO_ROOT_PASSWORD: 'REDACTED_HISTORICAL_CREDENTIAL',
    MINIO_REGION: 'us-east-1',
    MINIO_AVATAR_BUCKET: 'sihaty-avatars',
  };

  const configService = {
    getOrThrow: jest.fn((key: string) => {
      const value = configuration[key];

      if (!value) {
        throw new Error(`Missing configuration: ${key}`);
      }

      return value;
    }),
    get: jest.fn((key: string) => configuration[key]),
  };

  let service: AvatarStorageService;

  beforeEach(() => {
    jest.clearAllMocks();

    (Client as unknown as jest.Mock).mockImplementation(
      () => minioClient,
    );

    service = new AvatarStorageService(
      configService as unknown as ConfigService,
    );
  });

  it('configures the MinIO client from environment values', () => {
    expect(Client).toHaveBeenCalledWith({
      endPoint: 'minio',
      port: 9000,
      useSSL: false,
      accessKey: 'minioadmin',
      secretKey: 'REDACTED_HISTORICAL_CREDENTIAL',
      region: 'us-east-1',
    });
  });

  it('creates the avatar bucket and applies a public read policy', async () => {
    minioClient.bucketExists.mockResolvedValue(false);

    await service.onModuleInit();

    expect(minioClient.makeBucket).toHaveBeenCalledWith(
      'sihaty-avatars',
      'us-east-1',
    );
    expect(minioClient.setBucketPolicy).toHaveBeenCalledTimes(1);

    const [bucketName, serializedPolicy] =
      minioClient.setBucketPolicy.mock.calls[0];
    const policy = JSON.parse(serializedPolicy as string);

    expect(bucketName).toBe('sihaty-avatars');
    expect(policy.Statement[0]).toMatchObject({
      Effect: 'Allow',
      Action: ['s3:GetObject'],
      Resource: ['arn:aws:s3:::sihaty-avatars/*'],
    });
  });

  it('does not recreate an existing bucket', async () => {
    minioClient.bucketExists.mockResolvedValue(true);

    await service.onModuleInit();

    expect(minioClient.makeBucket).not.toHaveBeenCalled();
    expect(minioClient.setBucketPolicy).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['image/jpeg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
  ])('uploads %s avatars with the correct extension', async (mimeType, extension) => {
    const buffer = Buffer.from('image-bytes');

    const result = await service.uploadAvatar(
      'user-1',
      buffer,
      mimeType,
    );

    expect(result.objectName).toMatch(
      new RegExp(`^user-1/[0-9a-f-]+\\.${extension}$`),
    );
    expect(result.url).toBe(
      `http://localhost:9000/sihaty-avatars/${result.objectName}`,
    );
    expect(minioClient.putObject).toHaveBeenCalledWith(
      'sihaty-avatars',
      result.objectName,
      buffer,
      buffer.length,
      {
        'Content-Type': mimeType,
        'Cache-Control':
          'public, max-age=31536000, immutable',
      },
    );
  });

  it('rejects unsupported avatar MIME types', async () => {
    await expect(
      service.uploadAvatar(
        'user-1',
        Buffer.from('not-an-image'),
        'image/gif',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(minioClient.putObject).not.toHaveBeenCalled();
  });

  it('removes an avatar stored in the configured bucket', async () => {
    await service.deleteAvatarByUrl(
      'http://localhost:9000/sihaty-avatars/user-1/avatar.jpg',
    );

    expect(minioClient.removeObject).toHaveBeenCalledWith(
      'sihaty-avatars',
      'user-1/avatar.jpg',
    );
  });

  it.each([
    null,
    'https://external.example/avatar.jpg',
    'http://localhost:9000/another-bucket/avatar.jpg',
  ])('ignores avatar URLs not owned by this storage service', async (avatarUrl) => {
    await service.deleteAvatarByUrl(avatarUrl);

    expect(minioClient.removeObject).not.toHaveBeenCalled();
  });
});
