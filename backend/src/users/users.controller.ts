import {
  Body,
  Controller,
  Delete,
  Get,
  ParseFilePipeBuilder,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { UsersService } from './users.service';
import { UpdateMeDto } from './dto/update-me.dto';
import { FileInterceptor } from '@nestjs/platform-express';

const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024;

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getMe(@Req() request: Request & { user: JwtPayload }) {
    return this.usersService.findMe(request.user.sub);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  updateMe(
    @Req() request: Request & { user: JwtPayload },
    @Body() dto: UpdateMeDto,
  ) {
    return this.usersService.updateMe(request.user.sub, dto);
  }

  @Post('me/avatar')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FileInterceptor('avatar', {
      limits: {
        files: 1,
        fileSize: MAX_AVATAR_SIZE_BYTES,
      },
    }),
  )
  uploadAvatar(
    @Req()
    request: Request & { user: JwtPayload },

    @UploadedFile(
      new ParseFilePipeBuilder()
        .addMaxSizeValidator({
          maxSize: MAX_AVATAR_SIZE_BYTES,
        })
        .addFileTypeValidator({
          fileType: /^image\/(jpeg|png|webp)$/,
        })
        .build({
          fileIsRequired: true,
        }),
    )
    file: Express.Multer.File,
  ) {
    return this.usersService.uploadAvatar(request.user.sub, file);
  }

  @Delete('me/avatar')
  @UseGuards(JwtAuthGuard)
  removeAvatar(
    @Req()
    request: Request & { user: JwtPayload },
  ) {
    return this.usersService.removeAvatar(request.user.sub);
  }
}
