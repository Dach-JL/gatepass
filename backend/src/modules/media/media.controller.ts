import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@gatepass/shared';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { PosterUploadSignatureDto } from './dto/poster-upload-signature.dto';
import { MediaService } from './media.service';

@ApiTags('media')
@ApiBearerAuth()
@Roles(Role.ORGANIZER, Role.ADMIN)
@Controller('organizer/media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('poster-upload-signature')
  @ApiOperation({ summary: 'Generate signed Cloudinary upload parameters for an event poster' })
  createPosterSignature(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PosterUploadSignatureDto,
  ) {
    return this.mediaService.createPosterUploadSignature(user.id, dto);
  }
}
