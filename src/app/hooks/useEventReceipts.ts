/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { useMemo } from 'react';
import { ObservableValue } from 'neurone/lib/utils/observable';
import { useClient } from './useClient';
import { useObservableValuePromise } from './useObservableValue';
import { ThreadId } from '../../types/matrix/room';

export type EventReceipt = {
  userId: string;
  ts: number;
};

/**
 * Receipts of everyone who has read up to the given event.
 *
 * Only one receipt is kept per user and thread, and it may point at an event
 * that is not a message (reaction, edit, state event...). So a receipt counts if
 * it is for this event, or if it was sent after this event.
 *
 * The sender is always included, using the event's timestamp if they have no
 * matching receipt (Cinny does not send a receipt for your own message).
 */
export const useEventReceipts = (
  roomId: string,
  eventId: string,
  ts: number,
  senderId?: string,
  threadId?: string
): EventReceipt[] => {
  const ct = useClient();

  const receiptsResult = useObservableValuePromise(
    useMemo(() => {
      if (!roomId) return Promise.resolve(new ObservableValue(undefined, ''));
      return ct.storage.readReceipt.observableRead.queryIndex('roomId', roomId);
    }, [ct, roomId])
  );

  const receipts = useMemo(() => {
    const rs = receiptsResult.value;
    const matching: EventReceipt[] = rs
      ? rs
          .filter(
            (r) =>
              r.threadId === (threadId ?? ThreadId.Main) && (r.eventId === eventId || r.ts > ts)
          )
          .map((r) => ({ userId: r.userId, ts: r.ts }))
      : [];

    if (senderId && ts && !matching.some((r) => r.userId === senderId)) {
      matching.push({ userId: senderId, ts });
    }

    return matching;
  }, [receiptsResult, eventId, senderId, threadId, ts]);

  return receipts;
};
