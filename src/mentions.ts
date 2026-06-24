/**
 * Helpers for the bot @mention tokens LINE WORKS embeds in message text.
 *
 * When a user @mentions one or more bots, LINE WORKS renders each mention in
 * the message `content.text` as a `<dm botNo="<botId>">@DisplayName</dm>`
 * token. The numeric `botNo` equals the bot's `botId`, which is the reliable
 * key for mapping a mention back to a locally-hosted account (display names
 * are not — they can be renamed per group).
 */

/**
 * Extract the `botNo` values from every `<dm botNo="…">` token in the text,
 * in order of appearance (duplicates preserved — dedupe at the call site if
 * needed).
 */
export function parseDmBotNos(text: string): string[] {
  const re = /<dm\b[^>]*\bbotNo="(\d+)"[^>]*>/gi;
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    out.push(m[1]!);
  }
  return out;
}

/**
 * Strip `<dm …>@Name</dm>` mention tokens from the text, leaving just the
 * human content. Collapses the whitespace the tokens leave behind and trims,
 * so `<dm …>@A</dm> <dm …>@B</dm> Hello\n大家` becomes `Hello\n大家`.
 */
export function stripMentionTokens(text: string): string {
  return text
    .replace(/<dm\b[^>]*>.*?<\/dm>/gis, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();
}
