export type TextMessage = { to: string; body: string };

export function twilioSender(env: NodeJS.ProcessEnv): ((message: TextMessage) => Promise<void>) | undefined {
  const sid = env.TWILIO_ACCOUNT_SID;
  const token = env.TWILIO_AUTH_TOKEN;
  const from = env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from) return undefined;
  return async (message) => {
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ To: message.to, From: from, Body: message.body }),
    });
    if (!response.ok) throw new Error(`Twilio rejected the message (${response.status}).`);
  };
}
