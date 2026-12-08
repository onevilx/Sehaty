import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminRolesController } from './admin-roles.controller';
import { RolesService } from './roles.service';

@Module({
  imports: [AuthModule],
  controllers: [AdminRolesController],
  providers: [RolesService],
})
export class RbacModule {}
