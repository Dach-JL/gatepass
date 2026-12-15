import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { TicketsService } from './tickets.service';

@ApiTags('tickets')
@ApiBearerAuth()
@Controller()
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get('users/me/tickets')
  @ApiOperation({ summary: 'List issued tickets for the authenticated attendee' })
  listMine(@CurrentUser() user: AuthenticatedUser) {
    return this.ticketsService.listMyTickets(user);
  }

  @Get('tickets/:ticketId')
  @ApiOperation({
    summary: 'Retrieve own ticket details and active QR credential (ISSUED tickets only)',
  })
  getDetail(@CurrentUser() user: AuthenticatedUser, @Param('ticketId') ticketId: string) {
    return this.ticketsService.getTicketDetail(user, ticketId);
  }
}
