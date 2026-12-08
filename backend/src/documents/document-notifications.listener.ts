import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationsService } from '../notifications/notifications.service';

interface DocumentEvent {
  user_id: string;
  booking_id: string;
  document_id: string;
}

@Injectable()
export class DocumentNotificationsListener {
  constructor(private readonly notifications: NotificationsService) {}

  @OnEvent('document.correction_requested')
  correctionRequested(event: DocumentEvent) {
    return this.send(
      event,
      'document.correction_requested',
      'A booking document needs correction. Open your appointment details.',
    );
  }

  @OnEvent('document.replaced')
  replaced(event: DocumentEvent) {
    return this.send(
      event,
      'document.replaced',
      'Your replacement document is waiting for reception review.',
    );
  }

  @OnEvent('document.accepted')
  accepted(event: DocumentEvent) {
    return this.send(
      event,
      'document.accepted',
      'Your booking document has been accepted.',
    );
  }

  private send(event: DocumentEvent, type: string, message: string) {
    return this.notifications.create(event.user_id, type, {
      bookingId: event.booking_id,
      documentId: event.document_id,
      message,
    });
  }
}
