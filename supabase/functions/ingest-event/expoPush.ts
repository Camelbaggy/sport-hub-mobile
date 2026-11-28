export const EXPO_PUSH_ENDPOINT = 'https://exp.host/--/api/v2/push/send';
export const EXPO_PUSH_BATCH_SIZE = 100;

export interface ExpoPushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: 'default' | null;
  priority?: 'default' | 'normal' | 'high';
  channelId?: string;
}

export interface ExpoPushTicket {
  id?: string;
  status: 'ok' | 'error';
  message?: string;
  details?: {
    error?: string;
    [key: string]: unknown;
  };
}

export interface ExpoPushSendResult {
  tickets: ExpoPushTicket[];
  invalidTokens: string[];
  failedTokens: Array<{ token: string; error: string }>;
}

/**
 * Sends push notification messages to the Expo Push API in batches of at most 100 messages.
 * Returns the collected tickets and extracts tokens marked with `DeviceNotRegistered`.
 */
export async function sendExpoPushMessages(
  messages: ExpoPushMessage[],
  fetchFn: typeof fetch = fetch,
  endpoint: string = EXPO_PUSH_ENDPOINT,
): Promise<ExpoPushSendResult> {
  if (messages.length === 0) {
    return {
      tickets: [],
      invalidTokens: [],
      failedTokens: [],
    };
  }

  const tickets: ExpoPushTicket[] = [];
  const invalidTokenSet = new Set<string>();
  const failedTokens: Array<{ token: string; error: string }> = [];

  for (let i = 0; i < messages.length; i += EXPO_PUSH_BATCH_SIZE) {
    const chunk = messages.slice(i, i + EXPO_PUSH_BATCH_SIZE);

    const response = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(chunk),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(
        `Expo Push API HTTP ${response.status}: ${errorText || response.statusText}`,
      );
    }

    const payload = (await response.json()) as {
      data?: ExpoPushTicket[] | ExpoPushTicket;
    };

    const rawTickets = Array.isArray(payload?.data)
      ? payload.data
      : payload?.data
        ? [payload.data]
        : [];

    for (let idx = 0; idx < chunk.length; idx++) {
      const msg = chunk[idx];
      const ticket = rawTickets[idx];
      if (!ticket) {
        continue;
      }
      tickets.push(ticket);

      if (ticket.status === 'error') {
        const errorCode = ticket.details?.error ?? ticket.message ?? 'UnknownError';
        failedTokens.push({ token: msg.to, error: errorCode });
        if (ticket.details?.error === 'DeviceNotRegistered') {
          invalidTokenSet.add(msg.to);
        }
      }
    }
  }

  return {
    tickets,
    invalidTokens: Array.from(invalidTokenSet),
    failedTokens,
  };
}
