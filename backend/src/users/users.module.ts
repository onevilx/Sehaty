import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { StorageModule } from '../storage/storage.module';
import { AdminUsersController } from './admin-users.controller';

import { CircleController } from './circle.controller';
import { CircleService } from './circle.service';

@Module({
  imports: [AuthModule, StorageModule],
  controllers: [UsersController, AdminUsersController, CircleController],
  providers: [UsersService, CircleService],
})
export class UsersModule {}
