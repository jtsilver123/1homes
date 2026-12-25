# Owners' community: the plan

A private place in the admin for people who own a home here. Some rent, on this site or others; some only stay themselves. It gives both a reason to join: they know who their neighbours are, when friends are in town, and whom to ask for a plumber.

Built, and hidden until phase 2 (see `phase2/README.md`). It then appears once a home other than ours has an owner. Only the list under Later is not built.

## Who gets in

- Owners listed on at least one home, and Superadmins. Nobody else can read or write any of it, and that rule lives in the database.
- An owner who does not rent is added to a home that stays a draft. Guests never see it.

## Profiles

- A profile is one person or a couple. A couple shares one card, one set of dates and one answer to an event, and each signs in with their own email and gives their own first name. The card is titled with both ("Ana & Alex") once both have joined. Chat and events say which of them wrote or is hosting.
- If one of them leaves, or is taken off the home, the profile and its posts stay with the other, under that person's own name. The one who left can make their own.
- If a co-owner of the same home already has a profile, they are offered it; otherwise they make their own.
- Facts, all optional except the names: names ("Sam and Alex"), where they live, a short note about them, interests, languages, how long they have owned here, and a photo.
- Each owner says which property each of their homes is in (`lib/properties.ts`). It shows under the name on the card. Their unit number is separate: friends see it unless they choose any owner, or nobody. Once a unit number is saved, only a Superadmin can change it.
- Off until they choose to share: their home's name, that they rent it out, and contact details. A sign-in email is never shown.
- A profile is private (friends only, the default) or public (any owner here). Guests see neither. Anyone may read chat and events without a profile, but not post.
- Chat and events are open to every owner. Someone private who posts, hosts, answers or shares a trip with everyone appears by first name only, with no card, except to friends. They are told so beside the box they write in.
- Property and unit are kept in `home_units`, which only that home's owners and Superadmins can read. Never put them in `homes.data` or a function guests can call; the property alone is also in `homes.data.home`.

## Friends

- People ask, accept, decline, take back, end or block. A couple has one list, and either of them can answer.
- A decline is never announced: the request looks unanswered, then lapses after 90 days. Until 90 days after the decline, asking again looks the same and reaches nobody. A block works both ways and is not announced either.
- Public profiles can be browsed by property and name. A private person is found only by property and exact unit, which shows their name and nothing else. "Owners who know my unit can find me" switches that off. Ten searches and twenty requests a day at most.
- A co-owner of the same home is offered a couple's profile by name, even when it is private.

## In Cabo

- Owners add the dates they will be here. Each stay has its own setting: only me, friends, or any owner here. "Only me" is the default, because dates also say when a home is empty somewhere else.
- Those it is shared with see who is here now and who is coming. Past dates are removed from view.
- It is separate from bookings. Adding dates offers to block the home's calendar, and never does so by itself.

## Chat

- A few rooms, made by Superadmins: Welcome, Local tips, Home care, Rentals. Plain text, newest at the bottom, checked for new messages every 15 seconds while open.
- People can delete their own messages. A Superadmin can delete any message. Anyone can report one, and only Superadmins see reports.
- No private messages in the first version. They need blocking and more moderation than a small team can give.

## Local help

- Cleaners, repairs, chefs and drivers that owners use themselves, with a phone number or website and a line on why. Others can say they use them too.
- It is a list of owners' recommendations. We do not vet, hire or earn from anyone on it. People can edit or remove what they added, and anyone can report an entry; Superadmins can remove one, which is logged.

## Events

- Anyone with a profile can add one: title, when, where, details, most guests. Others say they are going, and how many.
- Every owner sees who is going. The person who made it, or a Superadmin, can change or cancel it.

## Monitor

- Superadmins only, and the database refuses everyone else. It works without a profile of their own.
- Reports first, then every message and event newest first, with filters for room, person and words. A Superadmin can remove a post, pause a profile, or open a post in its room.
- Members lists each profile's name, homes, state, joined date and recent posting. For a private profile, only the name, homes and state.
- Friends lists, unit numbers, trips not shared with every owner, and private facts never appear in Monitor. Elsewhere here a Superadmin sees what any other owner would. They can read a home's unit, and people are told so.
- A log keeps what Superadmins did to others' posts, profiles and rooms, with a copy of removed text, for 90 days. Nobody can edit it. What people delete themselves is never logged or copied.
- We say so openly: setting up a profile, and the line under the chat box, tell people what Superadmins can see, and that they may remove posts.

## Kept apart

- Owners never see each other's bookings, guests, rates in draft, fees or payouts here.
- The AI helper does not read the community.
- Joining says plainly who can see what, and asks people not to share guests' details.

## Later

Email summaries, private messages, photos in chat, home swaps.
