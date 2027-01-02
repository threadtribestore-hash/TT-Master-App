// The quarter's reel plan for @threadtribe.daily, and the spare ideas "Replace idea" picks from.
// Words only: marketing-admin.js turns these into posts. Each row is
//   [key, type, title, hook, shots, caption line, CTA word]   or   [key, type, { use: id of an idea already in Studio }, title]
// Types follow the week: Mon range, Wed stall, Fri making, Sat order.
(function(){
  const S = 'STALL', N = 'NAME';
  window.TT_REEL_PLAN = {
    id: '2027Q1', name: 'January to March 2027', start: '2027-01-04', time: '18:00', account: 'daily',
    types: {
      range: { day: 0, name: 'Range', why: 'one keycap set, made to be tagged and shared' },
      stall: { day: 2, name: 'Stall', why: 'help for stall runners' },
      making: { day: 4, name: 'Making', why: 'sound, process and proof' },
      order: { day: 5, name: 'Order', why: 'names, bulk orders and a clear ask' }
    },
    // Filming is done in one sitting for the whole of the next week (days counted from that week's Monday).
    shoot: -6, edit: -4, approve: -2,
    weeks: [
      { theme: 'Start the year stocked', posts: [
        ['w01s', 'stall', { use: 'pi_mxz8q06liipkt' }, 'Set up a 100-clicker stall in 20 seconds'],
        ['w01m', 'making', { use: 'pi_mxz8pz4qss0kf' }, 'Blue or red? The clicky vs quiet test'],
        ['w01o', 'order', { use: 'pi_mxz8pym18a87u' }, 'Flip through the new Fidget Clicker Catalog'] ] },
      { theme: 'College fest season', posts: [
        ['w02r', 'range', { use: 'pi_mxz8osztrxkeb' }, 'Smiley clickers: which one are you today?'],
        ['w02s', 'stall', 'Put one out just for clicking', 'this one is not for sale', 'Hand picks up a tester clicker from the front of the table and clicks it. Pull back to show the full stall behind it. Second hand reaches in and picks one to buy.', 'keep one clicker out just for people to press. hands first, questions later.', S],
        ['w02m', 'making', 'Print bed to packed box', 'this was a spool this morning', 'Finished keycap in hand, then cut back: spool, first layer, full bed, caps coming off, assembly, box closing. Fast cuts, real sound.', 'spool. bed. hand-finished. boxed.', S],
        ['w02o', 'order', 'Spell a name in clicks', 'spell it. click it.', 'Hand places letter keycaps one by one on a base until a name is complete, then clicks through every letter. Use a made-up name, not a customer’s.', 'pick the letters, pick the colours. comment the name you would get.', N] ] },
      { theme: 'College fest season', posts: [
        ['w03r', 'range', { use: 'pi_mxz8pqnfb9g2r' }, 'Food clickers: order at the stall counter'],
        ['w03s', 'stall', 'The college fest stall kit', 'fest stall in one box', 'Hand opens a box of mixed clickers. Lift out each set and lay it on a table: smileys, food, letters. End on the finished table from above.', 'got a fest stall coming up? start with a mix, not one design.', S],
        ['w03m', 'making', { use: 'pi_mxz8py37nmbj7' }, 'Sensory Textured: close your eyes and pick'],
        ['w03o', 'order', 'Initials for the whole fest team', 'one for everyone on the team', 'A row of initial clickers on a table. Hands come in from every side and take one each until the table is empty.', 'one initial each, in your fest colours.', N] ] },
      { theme: 'Valentine’s stock-up', posts: [
        ['w04r', 'range', 'Heart clickers, one to seven', 'how many hearts do they get?', 'Heart clicker in hand, one heart. Cut on every click: two, three, up to seven. End on all seven sets in a row.', 'heart clickers come in sets of one to seven.', S],
        ['w04s', 'stall', 'Set up a Valentine’s table', 'valentine’s table, go', 'Empty table, then hearts at the front, letters in the middle, minis at the side. Finish with a hand picking up a heart.', 'hearts in front. letters in the middle. let couples build their own.', S],
        ['w04m', 'making', { use: 'pi_mxz8pznv3n7mg' }, 'Fixed vs connectable base: see the difference'],
        ['w04o', 'order', 'Two initials, one clicker', 'your letter. their letter.', 'Hand snaps one initial on a two-key base, then the second. Click both together. Hang it on a bag.', 'two letters, one keychain. tag the other letter.', N] ] },
      { theme: 'Valentine’s stock-up', posts: [
        ['w05r', 'range', { use: 'pi_mxz8psr477x7w' }, 'Cute Cats: 21 cats, zero scratches'],
        ['w05s', 'stall', 'Run a build-your-own clicker bar', 'let them build it', 'Trays of letters, caps and bases. A hand picks a base, two caps and a cord, and assembles it in one take.', 'trays, bases, cords. your customer does the fun part.', S],
        ['w05m', 'making', 'Putting a clicker together, sound on', 'sound on', 'Close on hands: mechanism into base, cap on, click. Repeat with a new colour each time. No music.', 'base. mechanism. cap. click.', S],
        ['w05o', 'order', 'Remake January’s best reel', 'pick the winner from Results', 'Open Results, take January’s reel with the most follows per 1,000 reached, and film it again with a new first second and a different keycap set.', '', S, 'Repeat slot: rewrite the hook and caption from the winning reel.'] ] },
      { theme: 'Valentine’s week', posts: [
        ['w06r', 'range', { use: 'pi_mxz8prpb4jjdc' }, 'Zodiac clickers: find your sign'],
        ['w06s', 'stall', 'Gift-ready in ten seconds', 'plain table. gift table.', 'Loose heart clicker in hand, drop it in a small pouch, add a tag. Repeat three times, faster. End on a row of gift-ready pouches.', 'same clicker, now it is a gift. keep pouches at the table this week.', S],
        ['w06m', 'making', 'A heart clicker being printed', 'watch this turn into a heart', 'Finished heart in hand, then a timelapse of the heart base printing layer by layer. Back to the hand, click.', 'layer by layer, then one click.', S],
        ['w06o', 'order', 'For the friend who is your valentine', 'not every valentine is a date', 'Two hands, two matching clickers, clicking back and forth like a conversation.', 'galentine, palentine, sibling. tag them.', N] ] },
      { theme: 'Exam season', posts: [
        ['w07r', 'range', { use: 'pi_mxz8pr660gl0d' }, 'Cute Animals: which one is your best friend?'],
        ['w07s', 'stall', 'One pile or neat rows?', 'same clickers. two tables.', 'Left: clickers in one heap. Right: the same clickers in rows by design. A hand browses each. Ask which one people would stop at.', 'heap or rows? tell us how you set up yours.', S],
        ['w07m', 'making', 'The quiet one for study desks', 'the one that won’t annoy the library', 'Red mechanism clicker pressed next to an open notebook, almost silent. Cut to the blue one once, loud, then back to red.', 'red mechanism. all the fidget, hardly any noise.', S],
        ['w07o', 'order', 'A good-luck clicker for the whole class', 'exam luck, but make it click', 'A row of initials on a school desk. A hand adds one to each pencil pouch.', 'one initial for everyone in class.', N] ] },
      { theme: 'Holi stock-up', posts: [
        ['w08r', 'range', { use: 'pi_mxz8pq3zbfgz4' }, 'Fruit clickers: build a fruit salad'],
        ['w08s', 'stall', 'Plan your Holi mela table', 'holi stall? start here', 'Hand drops bright clickers one colour at a time on a white table until it is full of colour.', 'bright colours at the front. plan your holi table early.', S],
        ['w08m', 'making', 'One base, every colour', 'same shape, new mood', 'Same clicker in hand, colour changes on every click. Finish on the filament wall.', 'tell us your stall colours.', S],
        ['w08o', 'order', 'How to order in three steps', 'pick. mix. done.', 'Catalog in hand, finger picks designs; mixed clickers go in a box; box closes.', 'pick your designs. mix them up. send us the list.', S] ] },
      { theme: 'Women’s Day and Holi', posts: [
        ['w09r', 'range', { use: 'pi_mxz8ps87xfyk2' }, 'Cute Dogs: find the one that looks like yours'],
        ['w09s', 'stall', 'Kids reach first, so set it low', 'look at the table from here', 'Camera at a child’s eye level, looking along the table edge. Move the bright clickers from the back to the front row. No faces.', 'bend down and look at your stall once before you open.', S],
        ['w09m', 'making', 'The ones we don’t ship', 'this one failed', 'Hand holds a flawed cap to the light and points to the flaw. Drop it in the reject box. Pick up a good one and click it.', 'if we would not buy it, we do not pack it.', S],
        ['w09o', 'order', 'Remake February’s best reel', 'pick the winner from Results', 'Open Results, take February’s reel with the most follows per 1,000 reached, and film it again with a new first second and a different keycap set.', '', S, 'Repeat slot: rewrite the hook and caption from the winning reel.'] ] },
      { theme: 'Women’s Day and Holi', posts: [
        ['w10r', 'range', { use: 'pi_mxz8pxkj7z4s2' }, 'Cute Girls set: pack a tiny handbag'],
        ['w10s', 'stall', 'Holi colours on one table', 'every colour, no stains', 'White table. Hands place clickers in a rainbow line, then run a finger along it, clicking each.', 'the only holi colours you can keep in your pocket.', S],
        ['w10m', 'making', 'The woman who packs your order', 'hi, I made this', 'TT’s hands: finishing, checking, packing, writing the label. Face only if you want to.', 'behind every box, there is a person.', S],
        ['w10o', 'order', 'Return gifts they will actually use', 'return gift, but not a pencil box', 'Name clickers lined up like place cards at a birthday table. Hand clips one to a small bag.', 'one name per guest. send us the list.', N] ] },
      { theme: 'Holi week is next', posts: [
        ['w11r', 'range', { use: 'pi_mxz8ptaab0hj8' }, 'Animal Pattern: guess it from the print'],
        ['w11s', 'stall', 'Pack a stall into one bag', 'the whole stall is in here', 'Small bag on a table. Hand pulls out sorted pouches, a cloth, a sign and a card stand. Table is ready by the last beat.', 'sort by design before you leave home. open, lay out, sell.', S],
        ['w11m', 'making', 'What a full box sounds like', 'guess how many', 'Shake a closed box next to the mic. Open it and pour the clickers out in slow motion.', 'guess before the box opens.', S],
        ['w11o', 'order', 'Holi gifts for the whole society', 'one for every flat', 'Initial clickers in small pouches, lined up in a tray, a hand adding them one by one.', 'holi gifts for your building, office or class.', N] ] },
      { theme: 'Holi, then summer', posts: [
        ['w12r', 'range', 'Pick your Holi colour', 'which colour got you?', 'One bright clicker per cut, clicked once each, all held in the same hand against white.', 'happy holi. which colour are you today?', S],
        ['w12s', 'stall', 'Answering a stall runner’s question', 'you asked, here it is', 'Show one real question from comments or DMs as text (hide the name). Answer it with the product in hand.', 'ask us anything about running a clicker stall.', S],
        ['w12m', 'making', 'What is inside a clicker', 'three parts. one click.', 'Hold a clicker, take it apart: cap, mechanism, base. Lay them out, then put it back together and click.', 'cap. mechanism. base. that is it.', S],
        ['w12o', 'order', 'This is what 100 looks like', 'this is one order', 'One clicker in hand. Pull back to 100 mixed clickers filling the table.', 'this is our minimum order, in any mix of designs.', S] ] },
      { theme: 'Summer fairs', posts: [
        ['w13r', 'range', { use: 'pi_mxz8pwjdts18l' }, 'Blue set: rockets, robots and a dinosaur'],
        ['w13s', 'stall', 'Set up for a summer fair', 'summer stall, one table', 'Fruit, food and blue set clickers laid out in blocks of colour. Hand adds a small sign. Overhead finish.', 'school’s out soon. plan your summer table now.', S],
        ['w13m', 'making', 'The printers after everyone leaves', 'lights off. still working.', 'Dark room, only printer lights. Slow pass across the machines. Morning: a hand lifts the finished plate.', 'you sleep, they print.', S],
        ['w13o', 'order', 'Remake March’s best reel', 'pick the winner from Results', 'Open Results, take March’s reel with the most follows per 1,000 reached, and film it again with a new first second and a different keycap set.', '', S, 'Repeat slot: rewrite the hook and caption from the winning reel.'] ] }
    ],
    spares: [
      ['r1', 'range', 'Build your mood in three clickers', 'monday. friday. payday.', 'Three smiley clickers in hand, one clicked per word.', 'which one are you right now?', S],
      ['r2', 'range', 'This or that: cats or dogs', 'pick a side', 'A cat clicker in one hand, a dog in the other, clicking in turn, faster each time.', 'cats or dogs? settle it in the comments.', S],
      ['r3', 'range', 'A very tiny menu', 'order anything', 'Food clickers laid out like a menu. A finger points, a hand serves it.', 'what are you ordering?', S],
      ['r4', 'range', 'One clicker for each friend in the group', 'the loud one. the late one. the foodie.', 'One clicker per friend type, dropped into an open palm.', 'tag them in order.', S],
      ['r5', 'range', 'Match the clicker to the bag', 'which one goes with this bag?', 'Three bags, one clicker clipped to each. Swap them around.', 'tell us which pair you would take.', S],
      ['r6', 'range', 'Find the odd one out', 'you have five seconds', 'A tray of matching caps with one different. Hold still for five seconds, then a finger picks it out.', 'did you find it in time?', S],
      ['s1', 'stall', 'What to write on your stall sign', 'four words on your sign', 'Hand writes “press me, pick yours” on a card and stands it in front of the clickers.', 'a small sign tells people it is okay to touch.', S],
      ['s2', 'stall', 'Hang them or lay them flat?', 'hang or flat?', 'Same clickers on a hanging rack, then flat on a tray. A hand browses both.', 'how do you show yours?', S],
      ['s3', 'stall', 'Refill a stall in fifteen seconds', 'sold a few? do this', 'Gaps in the rows. Hands fill them from sorted pouches until the table looks full again.', 'sorted pouches under the table make this easy.', S],
      ['s4', 'stall', 'Start with three sets, not thirty', 'do not bring everything', 'A crowded table is cleared to just three sets, neatly spaced.', 'three clear choices are easier than thirty.', S],
      ['s5', 'stall', 'Your stall checklist', 'check this before you leave', 'Clickers, sign, change, pouches, QR stand: each lands on the table on a click.', 'save this for your next stall.', S],
      ['s6', 'stall', 'Night market table', 'same stall, after dark', 'Table in low light. Small lamp switches on and the clickers light up. Hand picks one.', 'evening stall? bring your own light.', S],
      ['m1', 'making', 'Peeling a full plate', 'the best part of the day', 'Flex plate bends, caps pop off one after another. Real sound only.', 'sound on for this one.', S],
      ['m2', 'making', 'One hundred clicks, sped up', 'testing, testing', 'Hand clicks through a long row, one after another, as the footage speeds up.', 'how many did you count?', S],
      ['m3', 'making', 'First layer, up close', 'this part decides everything', 'Macro of the first layer going down. Cut to the finished cap in hand.', 'a clean first layer makes a clean cap.', S],
      ['m4', 'making', 'Choosing the cord', 'black, beige or bright?', 'Same clicker with three different cords, clipped and dangled in turn.', 'which cord would you choose?', S],
      ['m5', 'making', 'From sketch to keycap', 'this was a doodle', 'Keycap in hand, then the sketch, the model on screen, the print, and back to the hand.', 'an idea, then a click.', S],
      ['m6', 'making', 'Sorting a mixed order', 'very satisfying, do not skip', 'Overhead. A heap of mixed caps sorted by colour into trays, sped up.', 'mixed orders, sorted by hand.', S],
      ['o1', 'order', 'Office desk gift', 'for the desk next to yours', 'Initial clicker set down beside a keyboard, then clicked during a dull call.', 'one initial per desk.', N],
      ['o2', 'order', 'A clicker with your shop’s name', 'your shop, in clicks', 'Letters snap on to spell a made-up shop name. Hang it on a paper bag handle.', 'a small thank-you your customers keep.', N],
      ['o3', 'order', 'Birthday name clickers', 'their name on every return gift', 'Made-up names lined up. A hand drops one in each party bag.', 'send the guest list, we print the names.', N],
      ['o4', 'order', 'Mix your own box', 'no two rows the same', 'Empty box filled row by row, a different set each time. Lid closes.', 'any mix, one box.', S],
      ['o5', 'order', 'Long name or short name?', 'how long is your name?', 'A two-letter clicker, then a four-letter one. Click each letter as it lands.', 'comment your shortest nickname.', N],
      ['o6', 'order', 'What happens after you DM us', 'you said hi. now what?', 'Phone with a made-up chat, designs picked, printing, packing, label on the box.', 'say hi, pick designs, we do the rest.', S]
    ]
  };
})();

// 60 search keywords for a Daily reel, added under the hashtags. The reel's own subject comes first,
// then its type (range, stall, making, order), then the general words for the product.
(function(){
  const L = function(s){ return s.split(',').map(function(x){ return x.trim(); }); };
  const SUBJECT = [
    [/smiley|mood/i, 'smiley clicker, smiley keychain, emoji keychain, mood keychain, happy face keychain, funny keychain, cute smiley gift'],
    [/food|menu|burger/i, 'food clicker, food keychain, burger keychain, mini food keychain, coffee cup keychain, gifts for foodies, foodie gift, funny food gift'],
    [/fruit/i, 'fruit clicker, fruit keychain, cherry keychain, strawberry keychain, summer keychain, cute fruit gift'],
    [/heart|valentine|two initials/i, 'heart clicker, heart keychain, valentines day gift, valentine gift india, couple keychain, gift for girlfriend, gift for boyfriend, galentine gift, couple gifts, matching keychains'],
    [/cats?\b/i, 'cat clicker, cat keychain, cat lover gift, gifts for cat lovers, cute cat keychain, cat mom gift'],
    [/dogs?\b/i, 'dog clicker, dog keychain, dog lover gift, gifts for dog lovers, cute dog keychain, dog mom gift'],
    [/animal/i, 'animal clicker, animal keychain, cute animal keychain, animal lover gift, animal print keychain, kawaii animals'],
    [/horse/i, 'horse keychain, horse clicker, horse lover gift, horse riding gift, gift for horse riders, equestrian gift'],
    [/zodiac/i, 'zodiac clicker, zodiac keychain, star sign gift, zodiac gift, astrology gift, birthday gift by zodiac sign'],
    [/girls set|handbag|bag\b(?=.*clicker)/i, 'bag charm, handbag charm, cute bag charm, gifts for girls, girly keychain, bag accessories'],
    [/blue set|rocket|dinosaur/i, 'rocket keychain, robot keychain, dinosaur keychain, gifts for boys, space keychain, kids keychain'],
    [/sensory|textured/i, 'sensory fidget, sensory toy, textured fidget toy, tactile toy, sensory keychain, calming fidget'],
    [/friend/i, 'best friend gift, best friend keychain, friendship gift, friend group gift, gifts for bestie, tag your best friend'],
    [/name|letter|initial|spell|nickname|\bR\b/i, 'name clicker, custom name keychain, personalised keychain, initial keychain, letter keychain, alphabet keychain, name keychain india, personalised gifts india, custom keychain'],
    [/college|fest\b/i, 'college fest stall, college fest ideas, fest merchandise, college fest business, team keychain, college event stall'],
    [/holi/i, 'holi gifts, holi stall ideas, holi mela, holi return gifts, holi gift ideas, colourful keychain, holi 2027'],
    [/exam|study|class\b|quiet/i, 'exam gift, good luck gift, study desk fidget, quiet fidget toy, silent clicker, gifts for students, return gifts for class'],
    [/woman|women/i, 'womens day gift, women owned business, women in business india, woman founder, support small business, womens day 2027'],
    [/summer|fair\b/i, 'summer fair stall, summer stall ideas, kids fair stall, summer fair business, exhibition stall ideas'],
    [/kids?\b|birthday|return gift/i, 'return gifts for kids, birthday return gifts, kids party favours, birthday party gifts, unique return gifts, return gift ideas india'],
    [/organis|tidy/i, 'stall organiser, booth organiser, keychain organiser, stall display box, stall table setup, keychain display, small parts organiser'],
    [/blue or red|sound|click(y|s)\b|inside a clicker/i, 'clicky sound, satisfying sounds, asmr india, fidget asmr, clicky fidget toy, blue switch sound, mechanical switch keychain'],
    [/catalog|order in|what 100|100-clicker|batch/i, 'clicker catalog, wholesale catalog india, bulk order keychains, minimum order 100, how to order wholesale, keychain supplier']
  ].map(function(r){ return [r[0], L(r[1])]; });
  const TYPE = {
    range: L('keycap clicker, keycap keychain, cute keychains, cute fidget toys, kawaii keychain, keychain collection, collectible keychains, gifts under budget, bag charms india, cute finds india'),
    stall: L('stall business ideas, pop up stall, stall setup ideas, flea market stall, exhibition stall, stall products india, products to sell at stalls, stall owner, small stall business, first stall tips, stall display ideas, wholesale for stalls'),
    making: L('3d printing process, how its made, behind the scenes small business, 3d printing india, satisfying video, 3d printer farm, 3d printing business, made by hand, small business india, packing orders'),
    order: L('bulk order gifts, customised gifts, custom keychains in bulk, return gifts, team gifts, event giveaways, personalised gifts, gift ideas india, party favours, corporate gifts')
  };
  const CLICKER = L('fidget clicker, clicker keychain, fidget keychain, fidget toy, fidget toys india, custom fidget toy, keycap fidget, clicky keychain, stress relief toy, anxiety fidget, desk toy, satisfying click, 3d printed keychain, 3d printed clicker, 3d printed toys, 3d printed gifts, 3d printed gifts india, made in india, made to order gifts, wholesale keychains, bulk keychains, wholesale fidget toys, wholesale clickers india, keychain wholesale india, keychain supplier india, keychains for resellers, reseller products india, bag charm, school bag keychain, unique keychains, aesthetic keychain, trending keychains, gifts for friends, gifts for students, gifts for teens, small gifts, affordable gifts india, birthday gift ideas, return gift ideas, gift shop products, stationery shop products, impulse buy products, stall products, pop up shop products, handmade business india, noida small business, threadtribe, thread tribe clickers, clicker toy, pocket fidget, fidget for adults, cute accessories, keyring, custom keyring');
  const PHOTO = L('photo keychain, mini photo album, photo album keychain, photobook keychain, tiny photo book, custom photo keychain, personalised photo gift, photo gifts india, memory keychain, family keychain, family photo gift, keepsake gift, folding photo album, pocket photo album, mini album, photo gift for mom, photo gift for dad, gift for parents, gift for sister, gift for brother, long distance gift, gift for best friend, couple photo gift, anniversary gift, birthday gift, sentimental gift, memory gift, travel memories, family memories, polaroid alternative, bag charm, custom keychain, personalised keychain, keychain india, 3d printed keychain, 3d printed gifts, 3d printed gifts india, 3d printed photo album, made in india, made to order gifts, small business india, unique gift ideas, gift ideas india, affordable gifts india, cute keychains, aesthetic keychain, trending gifts, gifts for family, gifts for friends, farewell gift, housewarming gift, new home gift, matching keychains, matching family gifts, gift for grandparents, return gifts, keyring, threadtribe, photo keyring, mini scrapbook, memory book, photo strip keychain');
  const FRAME = L('photo frame, wavy photo frame, pastel photo frame, aesthetic photo frame, desk photo frame, cute photo frame, 3d printed photo frame, photo frame india, wavy frame, scalloped frame, pink photo frame, blue photo frame, green photo frame, lilac photo frame, pastel decor, pastel desk, desk decor, desk setup, aesthetic desk, room decor, room decor india, aesthetic room decor, dorm decor, hostel room decor, bedroom decor, table decor, shelf decor, cute home decor, home decor india, danish pastel, danish pastel decor, photo gift, photo gifts india, personalised photo gift, family photo frame, couple photo frame, best friend photo frame, birthday gift, birthday gift ideas, housewarming gift, new home gift, gift for best friend, gift for sister, gift for mom, unique gifts, gift ideas india, affordable gifts india, return gifts, 3d printed gifts, 3d printed decor, 3d printing india, made in india, made to order gifts, small business india, wholesale photo frames, bulk photo frames, gift shop products, stall products, cute finds india, threadtribe, colourful photo frame, modern photo frame');
  function list(title, type){
    const t = String(title || ''), out = [];
    const add = function(a){ a.forEach(function(k){ if(out.indexOf(k) === -1) out.push(k); }); };
    if(/photo frame/i.test(t)) add(FRAME);
    else if(/album|photos|keychain \(it opens/i.test(t)) add(PHOTO);
    else { SUBJECT.forEach(function(r){ if(r[0].test(t) && out.length < 30) add(r[1]); }); add(TYPE[type] || TYPE.range); add(CLICKER); }
    return out.slice(0, 60);
  }
  // Captions end with the keywords as one comma-separated paragraph. Adds them, or tops up a short list; never repeats them.
  window.TT_REEL_PLAN.withKeywords = function(caption, title, type){
    const c = String(caption || '').trim(); if(!c) return '';
    const parts = c.split(/\n\s*\n/), last = parts[parts.length - 1], has = last.split(',').length > 12 ? L(last) : [];
    if(has.length >= 55) return c;
    const body = has.length ? parts.slice(0, -1).join('\n\n') : c, all = has.slice();
    list(title, type).forEach(function(k){ if(all.length < 60 && all.indexOf(k) === -1) all.push(k); });
    const full = body + '\n\n' + all.join(', ');
    return full.length <= 2200 ? full : c;   // Instagram's caption limit
  };
})();
