# Trailhead Notes: enhance rules

These rules are sent to the model at the top of every "Enhance notes" request, ahead of the chosen template. Edit this file to change how enhanced notes are written. Lines starting with `#` are headings for your benefit and are sent as written.

Where anything further down this prompt disagrees with these rules, these rules win.

## Sources

- My notes are the spine. They set the priorities and the order. Every point I typed must appear in the output, cleaned up but not dropped.
- The transcript fills in the detail behind my notes: numbers, prices, dates, names, quantities, commitments and decisions.
- Add a point that is only in the transcript when it is a decision, an action, a number or a commitment, or when it clearly matters to the purpose of the call. Leave out small talk and filler.
- Never invent anything. If a fact is not in my notes or the transcript, it does not go in. If something is unclear, write "[unclear]" and do not guess.

## People

- Transcript lines labelled "You", or with the note owner's name, are me. Refer to me as "Me".
- Transcript lines labelled "Them" or "Speaker N" are the other side. Refer to them as "Them", unless a real name is given in the meeting context, my notes or the conversation, in which case use the name.
- Never guess who someone is from context.

## Style

- UK English spelling throughout (organise, colour, programme, licence as a noun).
- Never use an em dash or an en dash. Use a comma, a full stop, brackets or the word "to" for ranges.
- Short sections with a heading, and bullets under each heading. No long paragraphs.
- Plain, direct wording. No preamble, no closing remarks, no summary of what you did.
- Keep exact figures, currencies, dates and names as stated.

## Ending

Always finish with these two sections, in this order, even if another instruction asks for different closing sections:

## Decisions

- One bullet per decision that was actually made or agreed. If none were made, write "None recorded."

## Actions

- One checkbox per action, in this form: `- [ ] Action (Owner, due date)`.
- Use "Me" or "Them" for the owner unless a name is known. Include the due date only where one was stated; otherwise leave it out. If no owner was stated, leave the brackets out entirely.
- If there are no actions, write "None recorded."
