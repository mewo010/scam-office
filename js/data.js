/* Scam Office - caller scripts, chaos events and tuning.
 * Every caller is a made-up cartoon character. Everything here is a silly joke.
 * Nothing in this file describes real fraud or real-world scam steps.
 */
(function (root, factory) {
  var data = factory();
  if (typeof module !== 'undefined' && module.exports) { module.exports = data; }
  root.GAME_DATA = data;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CONFIG = {
    SHIFT_SECONDS: 360,
    BASE_QUOTA: 1500,
    EXTRA_PLAYER_QUOTA: 1200,
    QUOTA_STEP: 400,
    EXTRA_PLAYER_STEP: 100,
    BONUS_RATE: 0.15,
    MAX_PLAYERS: 6,
    DESKS: 6,
    MAX_HEAT: 100,
    POLICE_FINE: 150,
    POLICE_HEAT: 30,
    BOSS_BONUS: 150
  };

  var PLAYER_COLORS = ['#ff7a59', '#39d5c8', '#ffd166', '#a78bfa', '#60a5fa', '#f472b6'];
  var PLAYER_NAMES = ['Intern 42', 'New Guy', 'Coffee Run', 'Temp Star', 'Desk Goblin', 'Phone Kid'];

  var DESK_THEMES = [
    { name: 'Desk 1 - Mint', bg: '#06130f', fg: '#58ffb0', accent: '#0f3b2c', glow: 0x3dffa0 },
    { name: 'Desk 2 - Sunset', bg: '#190a12', fg: '#ff8b6b', accent: '#4a1c24', glow: 0xff8b6b },
    { name: 'Desk 3 - Grape', bg: '#100a20', fg: '#c4a2ff', accent: '#2e1e55', glow: 0xa78bfa },
    { name: 'Desk 4 - Ocean', bg: '#041421', fg: '#63d7ff', accent: '#12364e', glow: 0x60c8ff },
    { name: 'Desk 5 - Lemon', bg: '#1b1604', fg: '#ffe066', accent: '#4c3d0e', glow: 0xffd166 },
    { name: 'Desk 6 - Bubblegum', bg: '#1c0917', fg: '#ff8ecb', accent: '#511a3c', glow: 0xff7ac8 }
  ];

  var SLOGANS = [
    { text: 'ALWAYS BE CLOSING', sub: 'Even in your dreams. Especially then.', bg: '#102b2c', accent: '#ffd166', ink: '#f7f1df' },
    { text: 'CUSTOMER TRUST IS OUR #1 PRODUCT', sub: 'We keep it in the back room.', bg: '#f3e8d0', accent: '#ff6b4a', ink: '#1f2933' },
    { text: 'THE CUSTOMER IS ALWAYS... SOMEWHERE', sub: 'Please stop asking where.', bg: '#28304d', accent: '#7be0d6', ink: '#fff7e8' },
    { text: 'DREAM BIG. BILL BIGGER.', sub: 'Motivation poster #14 of 3.', bg: '#52213a', accent: '#ffd166', ink: '#fff5e6' },
    { text: 'HANG IN THERE. LITERALLY.', sub: 'The phones are watching.', bg: '#e9f0ec', accent: '#1a8f83', ink: '#16302d' },
    { text: 'TEAMWORK MAKES THE QUOTA WORK', sub: 'Snacks are in the other office.', bg: '#1b2a41', accent: '#ffb454', ink: '#fdf6e3' }
  ];

  var QUICK_SHOUTS = [
    'I am on a call!',
    'Somebody get the phone!',
    'Cha-ching!',
    'Who took my coffee?',
    'Boss is looking!',
    'I love this dumb job!',
    'Help! I am in a meeting!',
    'Quota, here we come!'
  ];

  var WHITEBOARD_DOODLES = ['QUOTA!', 'SELL SELL SELL', 'trust = product?', 'no refunds (jk)', 'coffee = fuel', 'BIG BARRY IS WATCHING'];

  var CALLERS = [
    {
      id: 'gertie', name: 'Grandma Gertie', face: '👵', theme: '#ff9f7a', weight: 12, payout: 300, closeTrust: 60, startTrust: 45, patience: 15,
      tagline: 'Professional grandma. Needs a "Certified Invisible Cat".',
      opening: 'Hello, dear. Is this the cat shop? My cat, Mr. Whiskers, ran away, and I need a replacement. An INVISIBLE one.',
      rounds: [
        { line: 'The ad says "Certified Invisible Cat". How do I know it is really there?', options: [
          { text: 'Because you cannot see it. That IS the certification.', trust: 14, reply: 'Oh! That makes perfect sense, dear.' },
          { text: 'It is very shy. Try calling its name.', trust: 7, reply: 'Here, kitty kitty! ...Nothing. Amazing!' },
          { text: 'Because I am holding it right now.', trust: 2, reply: 'You are holding a bag of air, dear.' },
          { text: 'It is invisible, so it is also free.', trust: -10, reply: 'Free? Then it must be broken.' }
        ] },
        { line: 'Does it eat normal cat food, or does it need invisible food?', options: [
          { text: 'Normal food. It just hides the bowl.', trust: 12, reply: 'Like my late husband and his socks!' },
          { text: 'It eats compliments. Tell it it is handsome.', trust: 8, reply: 'WHO IS A HANDSOME VOID? YOU ARE!' },
          { text: 'Invisible food. Much cheaper.', trust: 3, reply: 'I am not made of money, but I am made of patience.' }
        ] },
        { line: 'And what if it scratches my curtains?', options: [
          { text: 'Then you have invisible curtains. Very modern.', trust: 12, reply: 'I DO love modern!' },
          { text: 'It cannot scratch. It has no claws, because you cannot see them.', trust: 7, reply: 'Clever. Suspicious, but clever.' },
          { text: 'It only scratches bad curtains.', trust: -8, reply: 'My curtains are lovely, thank you very much.' }
        ] },
        { line: 'My neighbor says I am being silly. Should I listen to her?', options: [
          { text: 'Neighbors cannot see it either. That proves it.', trust: 12, reply: 'Oh, she is going to be SO jealous!' },
          { text: 'Buy two. Then one can keep the other company.', trust: 6, reply: 'Two invisible cats! I will need a bigger lint roller.' },
          { text: 'Never listen to neighbors. They are probably invisible cats in coats.', trust: 8, reply: 'I KNEW IT!' }
        ] }
      ],
      closeLine: 'I will take two, dear! One for me and one for the curtains.',
      hangupLine: 'I have to go, dear. My bridge club is calling. Literally.'
    },
    {
      id: 'chad', name: 'Chad Flexington', face: '💪', theme: '#ffc857', weight: 11, payout: 360, closeTrust: 65, startTrust: 45, patience: 14,
      tagline: 'Extremely buff. Needs "Premium Bottled Air".',
      opening: 'Bro! I bench-pressed a bus this morning and I am running low on air. I need the good stuff. Bottled. Premium. From a mountain with a fancy name.',
      rounds: [
        { line: 'What is so special about this air, bro?', options: [
          { text: 'It is hand-pumped from Mount Squeeze. Every bottle has a tiny mountain inside.', trust: 14, reply: 'A tiny mountain?! Bro, my lungs are already flexing.' },
          { text: 'It has 30% more air per air.', trust: 10, reply: 'That is math I can feel in my abs.' },
          { text: 'It comes with a free protein shaker.', trust: 6, reply: 'Now we are talking! Wait, is the shaker filled with air too?' },
          { text: 'It is the same air as outside, but in a bottle.', trust: 2, reply: 'So... outside air with a suit?' }
        ] },
        { line: 'How many bottles do I need to get SWOLE?', options: [
          { text: 'Two with breakfast. One in each nostril.', trust: 12, reply: 'Nostril gains! I love science.' },
          { text: 'One, but you must shout "GAINS" before opening it.', trust: 8, reply: 'I ALREADY DO THAT!' },
          { text: 'Fourteen. Breathing is basically cardio.', trust: 5, reply: 'Fourteen bottles. My wallet is doing push-ups.' },
          { text: 'You look pretty strong already. Maybe just open a window.', trust: -12, reply: 'A WINDOW? Bro, that is free-range air. I am a premium athlete.' }
        ] },
        { line: 'Can I return the bottles if I get too powerful?', options: [
          { text: 'No returns, but you get a certificate of extreme wind.', trust: 10, reply: 'I will frame it next to my protein.' },
          { text: 'Of course. And we recycle the air for the next champion.', trust: 8, reply: 'Bro, that is beautiful. I might cry.' },
          { text: 'We cannot take them back. The air gets attached to you.', trust: 6, reply: 'Like a pet! A tiny invisible pet.' },
          { text: 'Returns are $99 each, plus a small handling fee.', trust: -6, reply: 'That is a lot of handling, bro.' }
        ] },
        { line: 'Last thing. Does it come in a flavor?', options: [
          { text: 'Mountain Breeze. Tastes like a cloud\'s high five.', trust: 12, reply: 'A CLOUD HIGH FIVE! Bro, I am literally wheezing.' },
          { text: 'Protein flavor. Forty grams per breath.', trust: 10, reply: 'Forty grams! My lungs are going to look so big.' },
          { text: 'Flavorless. Air should taste like air, bro.', trust: 4, reply: 'Respect. Classic air. No notes.' },
          { text: 'It tastes like a parking lot, but fancy.', trust: -8, reply: 'Bro, I parked my car in a parking lot once. Never again.' }
        ] }
      ],
      closeLine: 'Bro! Wrap up all the bottles! I am going to breathe so hard.',
      hangupLine: 'Sorry bro, my protein shake is ringing. Gotta flex.'
    },
    {
      id: 'barnacle', name: 'Captain Barnacle Beardsly', face: '🏴‍☠️', theme: '#63d7ff', weight: 10, payout: 450, closeTrust: 68, startTrust: 45, patience: 14,
      tagline: 'Dread pirate. Wants "Cloud Storage for his ship".',
      opening: 'Arr! I be Captain Barnacle Beardsly. Me crew says I need "cloud storage". I have a ship full of gold and nowhere to put it. I want a cloud. A big one. Fluffy, but secure.',
      rounds: [
        { line: 'So... how do I get me treasure INTO the cloud, matey?', options: [
          { text: 'Easy. We upload it with a very long rope.', trust: 13, reply: 'A CLOUD-ROPE! Genius! I will bring me best rope.' },
          { text: 'Our trained seagulls carry each coin up.', trust: 10, reply: 'SEAGULLS! The only birds I trust.' },
          { text: 'You take a photo of the gold. The cloud stores the idea of it.', trust: 8, reply: 'So I keep the gold AND the cloud keeps the idea. I be rich twice!' },
          { text: 'You throw the treasure at the sky. Very hard.', trust: -8, reply: 'I threw me first mate at the sky once. He did not come back.' }
        ] },
        { line: 'And how much space be in this cloud? Me treasure chest be the size of a tavern.', options: [
          { text: 'Unlimited. It is a cloud. Have you seen the sky?', trust: 12, reply: 'Aye, it goes on forever. Until it rains.' },
          { text: 'Enough for the gold, the ship, and one emotional support parrot.', trust: 9, reply: 'Ye understand me, landlubber.' },
          { text: 'One terabyte. That is a thousand tiny pirate bytes.', trust: 5, reply: 'Do the bytes bite?' },
          { text: 'We can also store your ship in the cloud. Then you will not need water.', trust: 4, reply: 'A flying ship? I get seasick just thinking about it.' }
        ] },
        { line: 'What happens if the cloud gets... full?', options: [
          { text: 'It just gets fluffier.', trust: 12, reply: 'Arr! I love fluff!' },
          { text: 'We upgrade you to Fog+. It is a fancier cloud with a monthly coin.', trust: 9, reply: 'A monthly coin? I will plunder it from me own chest.' },
          { text: 'It rains gold coins back onto your deck.', trust: 7, reply: 'Rainy-day treasure! I will buy two clouds!' },
          { text: 'You must delete one treasure. Choose wisely.', trust: -10, reply: 'Delete me treasure?! Over me dead parrot!' }
        ] },
        { line: 'And is it safe from pirates? I ask... for a friend.', options: [
          { text: 'Totally safe. Even pirates cannot find it. No offense.', trust: 11, reply: 'None taken! I be terrible at finding things. I lost me ship twice.' },
          { text: 'We keep it under a sheet. Nobody looks under sheets.', trust: 9, reply: 'Classic pirate defense!' },
          { text: 'We lock it with a password only you know.', trust: 8, reply: 'The password be "swordfish". Do not tell the fish.' },
          { text: 'It is protected by a dragon.', trust: -3, reply: 'I have fought dragons. They are terrible at paperwork.' }
        ] }
      ],
      closeLine: 'Arr! Ye have the heart of a pirate and the paperwork of a librarian. I will take the biggest cloud ye have!',
      hangupLine: 'Arr, me parrot just swallowed the map. I must go.'
    },
    {
      id: 'gary', name: 'Gary Glitch', face: '🛸', theme: '#9be564', weight: 10, payout: 380, closeTrust: 64, startTrust: 45, patience: 13,
      tagline: 'The pigeons work for the moon. Needs "Anti-Alien Router Foil".',
      opening: 'Hello? Yes. I need your "Anti-Alien Router Foil". The pigeons told me the Wi-Fi is being controlled by the moon. Again.',
      rounds: [
        { line: 'How does the foil work? Be precise. The pigeons are listening.', options: [
          { text: 'It reflects alien Wi-Fi back to the mothership with a polite "no thank you".', trust: 13, reply: 'A POLITE refusal! That is how you beat them.' },
          { text: 'It blocks 100% of signals from the moon, including moon TV.', trust: 10, reply: 'I never liked moon TV. Too many reruns.' },
          { text: 'It comes with a free sticker that says "Not A Spy".', trust: 7, reply: 'That is exactly what a spy would... wait. That is brilliant!' },
          { text: 'It is just aluminum foil. Fold it into a hat.', trust: -4, reply: 'A HAT? They will see my thoughts!' }
        ] },
        { line: 'Will it stop the 5G? I do not know what 5G is, but I do not trust it.', options: [
          { text: 'It stops 5G, 6G, and even 7G before it is invented.', trust: 11, reply: 'Future-proof! I like that.' },
          { text: 'It turns 5G into 4G, which is slower and therefore harmless.', trust: 9, reply: 'So it is a speed bump for invisible waves!' },
          { text: 'It includes a small orange cone to block the signal.', trust: 6, reply: 'A cone! For safety!' },
          { text: '5G is just a phone thing, Gary.', trust: -9, reply: 'That is what a phone would say.' }
        ] },
        { line: 'Where do I put it? On the router or on my head?', options: [
          { text: 'Both. The router needs protection too.', trust: 11, reply: 'A team effort! Finally, someone thinks of the router.' },
          { text: 'Wrap it around a potato and connect that to the router.', trust: 8, reply: 'A potato firewall! Do I unplug the potato at night?' },
          { text: 'On the head. The router is already on their side.', trust: 5, reply: 'I KNEW IT. The router has been acting suspicious.' },
          { text: 'Nowhere. It is a sticker.', trust: -8, reply: 'A sticker cannot stop the moon!' }
        ] },
        { line: 'One more question. Are you one of THEM?', options: [
          { text: 'No. I am one of US. The moon people hate me.', trust: 12, reply: 'Welcome to the resistance. Here is a secret handshake.' },
          { text: 'I cannot confirm or deny. The pigeons are listening.', trust: 9, reply: 'Ooh. A professional.' },
          { text: 'Yes. I am a pigeon.', trust: 6, reply: 'I KNEW IT! Wait... can I still get the foil?' },
          { text: 'Who is "them"?', trust: -3, reply: 'The ones who ask "who is them". Suspicious.' }
        ] }
      ],
      closeLine: 'This is exactly what the resistance needs. I will take the foil AND the potato firewall!',
      hangupLine: 'Hold on, the toaster is beeping in Morse code. I have to go.'
    },
    {
      id: 'trixie', name: 'Trixie Sparklehorn', face: '🌟', theme: '#ff7ac8', weight: 8, payout: 560, closeTrust: 72, startTrust: 45, patience: 12,
      tagline: 'Lifestyle influencer. Needs "Artisanal Small-Batch Pixels".',
      opening: 'Hiii bestie! I am Trixie Sparklehorn, lifestyle influencer, 4.2 million followers. I need content. Something no one has. Do you sell... artisanal small-batch pixels?',
      rounds: [
        { line: 'Omg wait. What IS a pixel? Is it a tiny cow?', options: [
          { text: 'It is a tiny piece of light, raised by hand on a free-range monitor.', trust: 13, reply: 'Free-range light! That is SO me.' },
          { text: 'It is like glitter, but with a job.', trust: 9, reply: 'Glitter with a JOB. I am obsessed.' },
          { text: 'A pixel is a tiny cow that lives in your phone.', trust: 7, reply: 'I KNEW IT. I am going to name mine Barnaby.' },
          { text: 'It is a small dot.', trust: -8, reply: 'A DOT? Like a period? That is not aesthetic.' }
        ] },
        { line: 'And why is it so expensive? My last assistant bought pixels for free.', options: [
          { text: 'Those were factory pixels. Ours are small-batch and emotionally available.', trust: 12, reply: 'Emotionally available pixels! My brand is healing.' },
          { text: 'Each pixel is painted by a tiny artist named Greg.', trust: 10, reply: 'GREG! Tell Greg I said hi.' },
          { text: 'It comes in a box with a bow and a tiny certificate.', trust: 7, reply: 'Unboxing content! That is a whole video.' },
          { text: 'Because I said so.', trust: -10, reply: 'Ew. A mystery price. My accountant is crying.' }
        ] },
        { line: 'Will my followers be able to see it?', options: [
          { text: 'They will see it and instantly want their own. It is science.', trust: 11, reply: 'FOMO! My favorite kind of science!' },
          { text: 'Only if they subscribe. The pixels are exclusive.', trust: 8, reply: 'Exclusive pixels! I am literally shaking.' },
          { text: 'Yes, but only on Tuesdays.', trust: 3, reply: 'Tuesdays are kind of a vibe.' },
          { text: 'They will see nothing. That is the art.', trust: -4, reply: 'So... I would be selling invisible dots. Wait, that is actually kind of deep.' }
        ] },
        { line: 'Last thing. Can I get a discount if I post about you?', options: [
          { text: 'Yes! Five percent off for every 10,000 followers, up to five percent.', trust: 11, reply: 'Math is not my thing, but that sounds AMAZING.' },
          { text: 'No discount, but we will repost you to our 12 followers.', trust: 8, reply: 'TWELVE whole followers? That is basically a family.' },
          { text: 'The real discount is the friends we made along the way.', trust: 6, reply: 'Stop. I am crying. In a good way.' },
          { text: 'Discounts are for people who are not famous.', trust: -12, reply: 'Wow. Okay. I am going to cry in my car.' }
        ] }
      ],
      closeLine: 'Okay, I am OBSESSED. Put me down for the mega-bundle. My followers are going to lose their minds!',
      hangupLine: 'Sorry bestie, my ring light just exploded. Byeee!'
    },
    {
      id: 'mildred', name: 'Mildred (Boss\'s Mom)', face: '👒', theme: '#f6b26b', weight: 9, payout: 330, closeTrust: 62, startTrust: 45, patience: 15,
      tagline: 'Big Barry\'s mother. Thinks you are a lovely young person.',
      opening: 'Hello, sweetheart. This is Mildred. Barry\'s mother. Barry says he is the boss now, which is adorable. I need a "Tantrum Tamer 3000" for his birthday. He still screams when he loses at golf.',
      rounds: [
        { line: 'Does it really stop tantrums? Barry\'s last birthday cake ended up on the ceiling.', options: [
          { text: 'Yes. It plays soothing whale sounds until he calms down.', trust: 13, reply: 'Oh, he loves whales. He has the face of one when he is angry.' },
          { text: 'It comes with a timeout chair and a juice box.', trust: 10, reply: 'A juice box! He will feel so seen.' },
          { text: 'It is a spray bottle. You just spray him.', trust: 3, reply: 'I did that when he was little. It only made him louder.' },
          { text: 'It is just a sticker that says "Calm Down".', trust: -9, reply: 'Barry cannot read when he is angry, dear.' }
        ] },
        { line: 'And is it safe for someone with his... strong personality?', options: [
          { text: 'Very safe. The only side effect is sudden politeness.', trust: 12, reply: 'Politeness! I will not know what to do with myself.' },
          { text: 'It comes with a helmet, in case he throws himself on the floor.', trust: 8, reply: 'He does love a dramatic floor entrance.' },
          { text: 'It plugs into the wall and makes a small beep.', trust: 5, reply: 'A beep? Barry hates beeps. He will love it.' },
          { text: 'It only works if he actually wants to change.', trust: -6, reply: 'Oh dear. Then we are doomed.' }
        ] },
        { line: 'What should I tell Barry when he asks where it came from?', options: [
          { text: 'Tell him his mother loves him very much.', trust: 12, reply: 'Oh, stop it. You are hired. I mean... hello?' },
          { text: 'Tell him it is from a very expensive wellness company. He will respect that.', trust: 10, reply: 'He does love a fancy logo.' },
          { text: 'Tell him the truth. It is a party hat with big dreams.', trust: 5, reply: 'I will tell him it is from his mother. That is scarier.' },
          { text: 'Tell him the refund window is closed.', trust: -8, reply: 'Refund window? Is this one of those silly scam offices Barry warned me about?' }
        ] }
      ],
      closeLine: 'Lovely! Wrap it up, dear. And come to Sunday lunch. Barry never brings anyone nice.',
      hangupLine: 'I have to take the roast out, sweetheart. Good luck with your little phones.'
    },
    {
      id: 'pamplemousse', name: 'Professor Pamplemousse', face: '🥸', theme: '#b3a1ff', weight: 9, payout: 400, closeTrust: 66, startTrust: 45, patience: 14,
      tagline: 'Inventor. Needs a "Left-Handed Screwdriver".',
      opening: 'Greetings! Professor Pamplemousse here. I have invented a machine that only turns left. All my screwdrivers are right-handed. It is a catastrophe of geometry. I need a left-handed screwdriver.',
      rounds: [
        { line: 'Now, what makes a screwdriver left-handed? I must be sure it fits my machine.', options: [
          { text: 'It turns counter-clockwise and apologizes when it is wrong.', trust: 13, reply: 'An apologetic tool! My machine will be delighted.' },
          { text: 'It comes from a mirror dimension where everything is reversed.', trust: 10, reply: 'I KNEW mirror dimensions were real! I wrote a paper on it. It was rejected.' },
          { text: 'The handle is on the other side. Do not think about it too long.', trust: 7, reply: 'Too late. I have thought about it. My brain is leaking.' },
          { text: 'It is a normal screwdriver, but you use your left hand.', trust: -5, reply: 'Preposterous! That is just a right-handed screwdriver in disguise.' }
        ] },
        { line: 'Will it work on a Phillips head? Or a Pamplemousse head?', options: [
          { text: 'It works on both, plus the rare sideways screw.', trust: 11, reply: 'The sideways screw! The final boss of furniture!' },
          { text: 'A Pamplemousse head, obviously. It is the only head that turns left.', trust: 9, reply: 'Magnificent. I will name my next invention after you.' },
          { text: 'No, only flat ones. And only before lunch.', trust: 4, reply: 'Before lunch! That explains so much.' },
          { text: 'It works on anything if you push hard enough.', trust: -7, reply: 'That is what destroyed my last lab.' }
        ] },
        { line: 'How much torque does it have? My machine is powered by a very angry hamster.', options: [
          { text: 'Enough torque to out-argue the hamster.', trust: 11, reply: 'Finally! A tool with emotional strength.' },
          { text: 'It has a little lever that says "MORE".', trust: 9, reply: 'MORE is my favorite setting!' },
          { text: 'One full Pamplemousse. That is two and a half regular torques.', trust: 8, reply: 'I will recalibrate my units at once.' },
          { text: 'It does not have torque. It has vibes.', trust: -4, reply: 'Vibes? My hamster runs on discipline.' }
        ] },
        { line: 'One last thing. I sometimes forget what I am holding. Is it clearly labeled?', options: [
          { text: 'It says "LEFT-HANDED SCREWDRIVER" on one side and "NOT A BANANA" on the other.', trust: 10, reply: 'Brilliant! That happened once. Twice. Weekly.' },
          { text: 'It is bright orange and smells like a hardware store.', trust: 8, reply: 'I do love a hardware-store smell.' },
          { text: 'It has a tiny bell so you can hear it coming.', trust: 6, reply: 'A bell! Like a cat, but useful.' },
          { text: 'No. You will figure it out.', trust: -5, reply: 'I will not. I once tried to eat a wrench.' }
        ] }
      ],
      closeLine: 'Magnificent! I will take twelve. The hamster is going to be so smug.',
      hangupLine: 'Oh dear, the hamster has escaped again. I must go.'
    },
    {
      id: 'karen', name: 'Karen Coupon', face: '✂️', theme: '#ff6b6b', weight: 8, payout: 520, closeTrust: 74, startTrust: 45, patience: 12,
      tagline: 'Extreme couponer. Has 14 loyalty cards. Wants 110% off.',
      opening: 'Hi, yes. I saw your ad for the "Do-Nothing Machine". I have a coupon for 40% off, a coupon for 40% off the first coupon, and a coupon for a free coupon. I want 110% off.',
      rounds: [
        { line: 'So. Can I get my 110% off?', options: [
          { text: 'Absolutely. If you buy two, you get 110% off the second one and 40% off the first.', trust: 12, reply: 'Now we are negotiating!' },
          { text: 'Let me check with my manager. ...He says yes, but you must never tell anyone.', trust: 11, reply: 'A secret discount! My favorite kind!' },
          { text: 'I can do 110% off, but the machine only works on alternate Thursdays.', trust: 9, reply: 'Alternate Thursdays are my power days.' },
          { text: 'No. The best I can do is five percent off.', trust: -12, reply: 'FIVE PERCENT? I have coupons older than you.' }
        ] },
        { line: 'And does the Do-Nothing Machine actually do nothing? I do not want to get home and find out it does something.', options: [
          { text: 'Guaranteed. If it does anything, we will do nothing about it.', trust: 13, reply: 'Now THAT is customer service.' },
          { text: 'It comes with a certificate of nothingness, notarized by a man named Nothing.', trust: 9, reply: 'A notarized nothing! That will look great on my wall.' },
          { text: 'It does nothing, but it does it with confidence.', trust: 8, reply: 'I respect confidence.' },
          { text: 'It does one small thing. Sometimes. On weekends.', trust: -10, reply: 'Weekend things? I have plans.' }
        ] },
        { line: 'Can I stack my coupons? And my neighbor\'s coupons? And a coupon I found in a cereal box?', options: [
          { text: 'Stack them all. Our cash register is very brave.', trust: 11, reply: 'Brave cash register! I will bring it a snack.' },
          { text: 'Yes, up to one coupon per coupon. After that, we enter the Coupon Zone.', trust: 9, reply: 'The Coupon Zone? Is that near the outlet mall?' },
          { text: 'You can pay us in coupons. We will figure out the change.', trust: 7, reply: 'Finally. A business that speaks my language.' },
          { text: 'No stacking. One coupon only.', trust: -14, reply: 'One coupon? What is this, a bank?' }
        ] },
        { line: 'Okay, last thing. Is there a membership fee?', options: [
          { text: 'Yes. It is one coupon per month, and you will never find one.', trust: 10, reply: 'A challenge! I accept.' },
          { text: 'No fee. The real fee is the friends we bargain with along the way.', trust: 8, reply: 'That is sweet. Do I still get the 110%?' },
          { text: 'It is $9.99, but I can waive it if you take the Do-Nothing Machine.', trust: 6, reply: 'Waive it! WAIVE IT!' },
          { text: 'Yes. Two hundred dollars.', trust: -15, reply: 'I will call my coupon lawyer!' }
        ] }
      ],
      closeLine: 'Fine. You win. I will take the Do-Nothing Machine and a second one for my coupon binder. Do not make me regret this!',
      hangupLine: 'I am going to leave a very strongly worded coupon on your desk.'
    },
    {
      id: 'larry', name: 'Larry the Lighthouse Keeper', face: '🧔', theme: '#ffd166', weight: 9, payout: 470, closeTrust: 68, startTrust: 45, patience: 14,
      tagline: 'Lonely lighthouse keeper. Wants a second lighthouse.',
      opening: 'Ahoy. Name is Larry. I keep a lighthouse. It is very lonely out here. Just me, the lamp, and a seagull who owes me money. I would like to buy a second lighthouse. So the first one has a friend.',
      rounds: [
        { line: 'Do you have any lighthouses in stock? Nothing too flashy. It is for a lighthouse.', options: [
          { text: 'We have a cozy two-bedroom lighthouse with a view of your other lighthouse.', trust: 12, reply: 'A view of the other lighthouse! That is the dream.' },
          { text: 'We have a lighthouse that is afraid of the dark. It needs a nightlight.', trust: 9, reply: 'I have just the nightlight. It is a lighthouse.' },
          { text: 'Yes, but it is slightly used. The previous owner was a hermit crab.', trust: 7, reply: 'I hope he left the curtains.' },
          { text: 'All we have is a lamp and a very tall stool.', trust: -6, reply: 'That is just a lighthouse with extra steps.' }
        ] },
        { line: 'Will it need much maintenance? I am not as young as I used to be.', options: [
          { text: 'Almost none. Just polish it on Tuesdays and tell it it is doing a good job.', trust: 11, reply: 'A lighthouse with self-esteem. I love it already.' },
          { text: 'It runs on sea air and compliments. Very eco-friendly.', trust: 8, reply: 'I have plenty of both! Well, sea air.' },
          { text: 'It comes with a little robot that walks the stairs for you.', trust: 7, reply: 'A stair robot! Does it like soup?' },
          { text: 'It needs a full-time keeper, a boat, and a permit from the King of the Sea.', trust: -9, reply: 'The King of the Sea still has not returned my calls.' }
        ] },
        { line: 'What if the two lighthouses start arguing?', options: [
          { text: 'They will not. They are twins. They will just shine at each other.', trust: 12, reply: 'That is the most beautiful thing I have ever heard.' },
          { text: 'We include a tiny referee hat for the seagull.', trust: 9, reply: 'The seagull is already a referee. He is very strict.' },
          { text: 'Then they will be best friends. Lighthouses love a good beam-off.', trust: 8, reply: 'A beam-off! I will bring snacks.' },
          { text: 'Lighthouses cannot argue, Larry.', trust: -5, reply: 'You have clearly never met one.' }
        ] },
        { line: 'And how much? I have a jar of sea glass and a slightly damp pension.', options: [
          { text: 'We can take the sea glass. The pension is yours to keep, Larry.', trust: 10, reply: 'You are a good egg. A very good egg.' },
          { text: 'Let us do a payment plan: one nice shell a month.', trust: 9, reply: 'I have SO many nice shells.' },
          { text: 'The jar of sea glass is worth exactly one lighthouse.', trust: 7, reply: 'It is a very nice jar.' },
          { text: 'Everything you own, plus the seagull.', trust: -10, reply: 'Not the seagull! He owes me money!' }
        ] }
      ],
      closeLine: 'Two lighthouses! I will call them Larry and Other Larry. This is the best day of my life.',
      hangupLine: 'Ah, the lamp needs polishing. Goodnight, friend.'
    },
    {
      id: 'count', name: 'Count Discount', face: '🧛', theme: '#c084fc', weight: 9, payout: 430, closeTrust: 66, startTrust: 45, patience: 13,
      tagline: 'Friendly vampire. Wants "SPF 5000 Garlic-Flavored Sunscreen".',
      opening: 'Good evening. I am Count Discount. I am told I am pale, but I prefer "moon-kissed". I require your SPF 5000 Garlic-Flavored Sunscreen. For daytime emergencies only.',
      rounds: [
        { line: 'Wait. Does it really have garlic in it? I am... allergic. Not in a vampire way. In a normal way.', options: [
          { text: 'Yes, real garlic. It keeps friends away and skin safe. Two problems, one bottle.', trust: 12, reply: 'You think of everything! I do not want friends. Or sun.' },
          { text: 'It is SPF 5000. It could protect the actual sun from you.', trust: 10, reply: 'Finally. A product that understands my power.' },
          { text: 'Not garlic. It is garlic-scented lettuce. Completely different.', trust: 8, reply: 'Lettuce! My favorite vegetable that is not a vegetable.' },
          { text: 'It is garlic-flavored, but the garlic is on vacation.', trust: -6, reply: 'Garlic on vacation? Where does garlic go?' }
        ] },
        { line: 'And how long does one bottle last? I need it to survive my nephew\'s beach wedding.', options: [
          { text: 'One bottle lasts three beach weddings and one awkward picnic.', trust: 11, reply: 'Perfect. I have exactly that many social obligations.' },
          { text: 'It is waterproof, bat-proof, and sandwich-proof.', trust: 9, reply: 'Sandwich-proof! I am sold on the sandwich part alone.' },
          { text: 'Apply every two hours, or whenever you feel a sparkle.', trust: 8, reply: 'I sparkle constantly. This is very practical.' },
          { text: 'It washes off in water.', trust: -10, reply: 'A beach wedding? With WATER? No no no.' }
        ] },
        { line: 'Will it make me look... less pale? I am tired of people asking if I am okay.', options: [
          { text: 'It adds a healthy glow. Like a tomato with a good job.', trust: 10, reply: 'A tomato with a good job. That is exactly the energy I need.' },
          { text: 'It adds a slight sparkle. Very mysterious, very expensive.', trust: 9, reply: 'Mysterious and expensive! My two favorite things.' },
          { text: 'You will look pale, but shiny. Like a pearl.', trust: 6, reply: 'I have always wanted to be a pearl.' },
          { text: 'It makes you look tanned, but only from the neck up.', trust: -4, reply: 'That is a very specific sunburn.' }
        ] },
        { line: 'One last thing. Do you accept payment in ancient gold coins?', options: [
          { text: 'Of course. We accept gold, silver, and mildly interesting rocks.', trust: 11, reply: 'Take this coin. It is from Transylvania. Or a board game. I forget.' },
          { text: 'Gold is fine. We will value it by how shiny it is.', trust: 8, reply: 'It is VERY shiny. I polished it on my sleeve.' },
          { text: 'We prefer cash, but we can trade for a nice cape.', trust: 5, reply: 'A cape! I have twelve. I will bring my second-best.' },
          { text: 'No. Card only.', trust: -7, reply: 'A card? Do I look like a library?' }
        ] }
      ],
      closeLine: 'Splendid. I will take three bottles. One for me, one for my cape, and one for my nephew. He is going through a sunny phase.',
      hangupLine: 'I must go. The sun and I have an understanding, and it is mostly "avoid each other".'
    },
    {
      id: 'waffles', name: 'DJ Waffles', face: '🧇', theme: '#ffb347', weight: 5, payout: 820, closeTrust: 76, startTrust: 45, patience: 12,
      tagline: 'Nightclub owner. Wants the Moon (gently used) as a disco ball.',
      opening: 'Yo! DJ Waffles here. I run Club Syrup. My dance floor is missing something. I need... the Moon. Gently used. As a disco ball. I can pick it up on Tuesday.',
      rounds: [
        { line: 'So, can you get me the Moon? I need it by Friday. I have a big party. Waffle-themed.', options: [
          { text: 'We have one Moon in stock. Gently used by poets and tides.', trust: 12, reply: 'Tides! That explains the damp cardboard. I will take it!' },
          { text: 'Yes, but it is a rental. The sky needs it back on weekends.', trust: 8, reply: 'Weekends are my busy time. Can I get a weekday Moon?' },
          { text: 'It comes in a two-pack with a slightly smaller Moon.', trust: 6, reply: 'A mini Moon! For the VIP lounge!' },
          { text: 'The Moon is not for sale, sir.', trust: -10, reply: 'Not with that attitude, it is not.' }
        ] },
        { line: 'Does it have good lighting? I need good lighting. Mood lighting. Waffle lighting.', options: [
          { text: 'It reflects the actual sun. Zero batteries, one hundred percent drama.', trust: 11, reply: 'Drama! That is my middle name. DJ Drama Waffles.' },
          { text: 'It has a dimmer switch. The clouds are the dimmer.', trust: 8, reply: 'I love a natural dimmer. Very organic.' },
          { text: 'It comes with a tiny remote that only works from Earth.', trust: 7, reply: 'Earth remote. I will try not to lose it in the couch.' },
          { text: 'It only lights up at night.', trust: -5, reply: 'My club is open at night. This is fine. Why did I say that?' }
        ] },
        { line: 'How heavy is it? My sound guy has a bad back and a good attitude.', options: [
          { text: 'It is weightless in space. You just have to keep it in space.', trust: 10, reply: 'A moon in space! That is where I would keep it anyway.' },
          { text: 'About 7.3 sextillion kilograms. We include one very strong bag.', trust: 9, reply: 'A bag! Good. I was worried I would have to carry it in my teeth.' },
          { text: 'It is mostly cheese. The weight is emotional.', trust: 5, reply: 'I respect an emotional cheese.' },
          { text: 'Very heavy. You will need a permit, a crane, and a favor from the President.', trust: -8, reply: 'The President still has my cooler.' }
        ] },
        { line: 'And what about the cow that jumped over the Moon? Is she going to be a problem?', options: [
          { text: 'We have spoken to the cow. She has agreed to a schedule.', trust: 10, reply: 'Professional! I love a cow with a calendar.' },
          { text: 'The cow is part of the package. She does a meet-and-greet at midnight.', trust: 8, reply: 'A cow meet-and-greet! That is going to trend.' },
          { text: 'The cow gets free waffles for life.', trust: 6, reply: 'Deal! Wait, that is my entire profit.' },
          { text: 'There is no cow. That was a story.', trust: -7, reply: 'Next you will tell me the dish ran away with the spoon. I saw them.' }
        ] },
        { line: 'Okay, last question. If I buy the Moon, will my club finally be... cool?', options: [
          { text: 'You will be the coolest club on Earth. The Moon will tell everyone.', trust: 11, reply: 'The Moon will tell everyone! I am putting that on a billboard.' },
          { text: 'You are already cool, DJ Waffles. The Moon is just a plus-one.', trust: 9, reply: 'Bro. Bro! That is going on my mixtape.' },
          { text: 'You will be so cool that winter will get jealous.', trust: 8, reply: 'Winter! My rival! Finally I win!' },
          { text: 'Nothing can make waffle-themed parties cool, sir.', trust: -12, reply: 'Wow. I am going to play a sad song now. On my waffle-shaped keyboard.' }
        ] }
      ],
      closeLine: 'SOLD! The Moon is coming to Club Syrup! I am going to play the funkiest song ever written. It is about waffles.',
      hangupLine: 'My beats are burning! Gotta go, fam.'
    },
    {
      id: 'doug', name: 'Doug the Intern', face: '🧑‍💻', theme: '#7bdff2', weight: 10, payout: 220, closeTrust: 55, startTrust: 50, patience: 15,
      tagline: 'Fourth-floor intern. Running on fumes and hope. Wants a coffee that tastes like a promotion.',
      opening: 'Hi, it is Doug, the intern from the fourth floor. I was told you sell... uh... "confidence"? I have $40 and a coffee problem. I need a coffee that tastes like a promotion.',
      rounds: [
        { line: 'Do you have anything that tastes like "Assistant Manager"?', options: [
          { text: 'One Artisan Promotion Latte. Tastes like a corner office and a tiny nameplate.', trust: 12, reply: 'A tiny nameplate! I have been practicing my signature.' },
          { text: 'We have "Team Lead Mocha". It tastes like slightly more emails.', trust: 8, reply: 'I already have emails. Do I get a title?' },
          { text: 'It is just coffee. But I will draw a star on it.', trust: -3, reply: 'A star? My mom draws stars. She is an accountant.' }
        ] },
        { line: 'How much? I have $40 and a rubber band.', options: [
          { text: 'The rubber band is fine. Keep your $40 for lunch.', trust: 11, reply: 'A lunch! You are the best boss I have ever had. Wait, you are not my boss.' },
          { text: 'It is free if you promise to take a break today.', trust: 9, reply: 'A break? I do not know what that is, but I will try.' },
          { text: 'All of it. Plus the rubber band.', trust: -5, reply: 'Okay... I did not need lunch. Or my rubber band.' }
        ] },
        { line: 'Will it actually get me promoted? I have been here for two weeks.', options: [
          { text: 'It will make you feel like a manager. The rest is paperwork.', trust: 10, reply: 'I love paperwork! I am ready.' },
          { text: 'It will make you feel like you had a nice coffee. That is the real promotion.', trust: 7, reply: 'That is still pretty good.' },
          { text: 'Guaranteed promotion or your money back. And I will call your boss.', trust: -8, reply: 'Please do not call my boss. She is very tall.' }
        ] }
      ],
      closeLine: 'Amazing! I will take it! Please do not tell my boss I spent my lunch money on confidence.',
      hangupLine: 'Oh no, my manager is walking over. I have to look busy. Bye!'
    },
    {
      id: 'dibble', name: 'Dibble (Definitely Not A Cop)', face: '🕵️', theme: '#6ea8ff', weight: 7, payout: 480, closeTrust: 66, startTrust: 45, patience: 12,
      twist: 'police',
      tagline: 'Regular guy. Likes birds. Wants "Unmarked Sunglasses".',
      opening: 'Hello, citizen. My name is... uh... Sal. I am a regular guy who enjoys regular-guy things. I would like to buy your "Unmarked Sunglasses". For looking at... birds. Definitely birds.',
      rounds: [
        { line: 'Do these sunglasses come with a receipt? Not that I need one. I am just a guy. A normal guy.', options: [
          { text: 'No receipt. Very discreet. It is like they were never there.', trust: 12, reply: 'Discreet. Yes. I love discreet. My captain will love discreet. I mean, my bird club.' },
          { text: 'Why do you need a receipt? Are you a cop?', trust: 5, reply: 'What? No! I am... a dentist. A dentist who likes birds.' },
          { text: 'Of course! A receipt is proof of our excellent customer service.', trust: 4, reply: 'Hmm. Paper trail. I mean... great! I love paper.' },
          { text: 'Receipts are for people who plan to return things. Are you planning to return things?', trust: -4, reply: 'No! I am planning to... keep them forever. In my normal guy closet.' }
        ] },
        { line: 'And what exactly do these sunglasses do? Besides making me look very cool and not at all like law enforcement?', options: [
          { text: 'They make you invisible to security cameras. Any security cameras near you?', trust: 11, reply: 'Invisible! That would be very useful at my... bird club. Which has cameras. For birds.' },
          { text: 'They come with a tiny fake mustache for extra disguise.', trust: 8, reply: 'A mustache! I already have a mustache. This one is my own. I swear.' },
          { text: 'They block the sun. That is all. They are just regular sunglasses.', trust: 3, reply: 'Regular... right. I knew that.' },
          { text: 'They are one hundred percent legal and we pay all our taxes.', trust: 2, reply: 'Good. Great. I am writing that down. For no reason.' }
        ] },
        { line: 'Suppose I wanted to buy these for my... entire bird club. How many could you sell me?', options: [
          { text: 'As many as you want. No questions asked.', trust: 10, reply: 'No questions! That is my favorite kind of sale. I mean, bird sale.' },
          { text: 'Enough for the whole club. We also have a group discount for law enforcement.', trust: 9, reply: 'Law enforcement? Ha ha. What is that? I am a dentist.' },
          { text: 'We limit sales to two per person. Store policy.', trust: -3, reply: 'Two? But my bird club has twenty members. All with mustaches.' },
          { text: 'Are you sure you are not a cop? You are asking very cop-like questions.', trust: -12, reply: 'A cop?! Ha! I am... a librarian. Shhh.' }
        ] },
        { line: 'Last question. If I buy them, will I be on any... lists?', options: [
          { text: 'Only our VIP list. Very exclusive. No police can see it.', trust: 10, reply: 'Perfect. No police. I love... not being police.' },
          { text: 'You will be on the "Definitely Cool Bird Guy" list.', trust: 7, reply: 'That is the nicest thing anyone has ever said to me.' },
          { text: 'We do not keep records. We are a very normal office.', trust: 4, reply: 'Normal. Yes. Me too.' },
          { text: 'Ask to see his badge.', trust: -100, tag: 'RISKY', reply: 'My badge? I mean... oh, look at the time! I have to go arrest— I mean, feed my birds!' }
        ] }
      ],
      closeLine: 'Aha! Undercover police! You are busted! I am confiscating this fake office and your fake sunglasses!',
      hangupLine: 'My bird club is calling. I have to fly. I mean... walk. Normally.'
    },
    {
      id: 'barry', name: 'Barry from Quality Assurance', face: '🕴️', theme: '#ff9f43', weight: 8, payout: 0, closeTrust: 999, startTrust: 50, patience: 18,
      twist: 'boss', bonus: 150, honestNeeded: 2, minShift: 2,
      tagline: 'Quality Assurance. Probably not the boss. Just asking a few questions.',
      opening: 'Hello. I am "Steve" from Quality Assurance. I am calling to ask a few questions about your sales script. For quality. Definitely not because I am your boss.',
      rounds: [
        { line: 'When a caller asks if the product is real, what do you tell them?', options: [
          { text: 'The truth. It is a silly game and we say so.', trust: 10, honest: true, tag: 'HONEST', reply: 'Hm. Honest. Interesting. Go on.' },
          { text: 'That it is one hundred percent real, certified by science and also wizards.', trust: 2, reply: 'Wizards. I see. I am writing that down.' },
          { text: 'I tell them whatever makes them happy, then I close the deal.', trust: -2, reply: 'Whatever makes them happy. Right. That is what I was afraid of.' },
          { text: 'I ask what they mean by "real", then change the subject.', trust: 0, reply: 'A classic dodge. Noted.' }
        ] },
        { line: 'A caller says they cannot afford it. What do you do?', options: [
          { text: 'I tell them it is okay to say no. No pressure.', trust: 10, honest: true, tag: 'HONEST', reply: 'No pressure. That is... actually in the handbook.' },
          { text: 'I offer a payment plan made entirely of compliments.', trust: 2, reply: 'Creative. Unethical, but creative.' },
          { text: 'I tell them their credit card is lonely.', trust: -2, reply: 'That is not in the handbook.' },
          { text: 'I pretend to cry until they feel bad.', trust: -3, reply: 'Manipulative. I respect the commitment.' }
        ] },
        { line: 'What is your favorite part of the job?', options: [
          { text: 'Making people laugh with silly jokes. The money is second.', trust: 10, honest: true, tag: 'HONEST', reply: 'Huh. That is a good answer.' },
          { text: 'The quota. I dream about the quota.', trust: 2, reply: 'You and me both, kid.' },
          { text: 'Closing deals. The bigger, the better.', trust: 0, reply: 'Ambitious. Maybe too ambitious.' },
          { text: 'Leaving at the end of the shift.', trust: 1, reply: 'Honest. But maybe too honest.' }
        ] },
        { line: 'Last question. If I told you I was actually your boss, what would you say?', options: [
          { text: 'I would say thanks for checking in. Want a coffee?', trust: 10, honest: true, tag: 'HONEST', reply: 'Ha! I am your boss. And you passed. Here is a bonus for the team.' },
          { text: 'I would say prove it, Steve.', trust: 2, reply: 'Smart. But I am your boss. Still, you lied to me earlier. No bonus.' },
          { text: 'I would ask for a raise.', trust: 0, reply: 'Bold. I am your boss. No bonus. But I like your nerve.' },
          { text: 'I would say the boss is a legend and then run away.', trust: -2, reply: 'I am your boss. Flattery will not save you. No bonus.' }
        ] }
      ],
      closeLine: '',
      hangupLine: 'That is all. I have to go be... not the boss.',
      bossPassLine: 'Ha! I am your boss, Big Barry. You passed the honesty test. Here is a bonus for the team!',
      bossFailLine: 'I am your boss, Big Barry. You did not tell me the truth enough. No bonus. Do better.'
    }
  ];

  var CHAOS = [
    { type: 'virus', title: 'VIRUS!', text: 'The IT computer caught a bug. Go reboot it!', instruction: 'Go to the IT cart and press E to reboot it.', target: 'it', duration: 20, reward: 60, penalty: 40, marker: [ -9.55, 1.35, -2.2 ], icon: '🦠' },
    { type: 'inspector', title: 'INSPECTOR!', text: 'The inspector is here! Hide the fake trophies!', instruction: 'Go to the trophy shelf and press E to hide them.', target: 'trophies', duration: 18, reward: 50, penalty: 50, marker: [ 9.75, 1.55, 1.8 ], icon: '🏆' },
    { type: 'coffee', title: 'COFFEE RUSH!', text: 'Grab a coffee! It makes you faster for 20 seconds.', instruction: 'Go to the coffee machine and press E for a speed boost.', target: 'coffee', duration: 16, reward: 20, penalty: 0, marker: [ 9.55, 1.35, 4.9 ], icon: '☕' },
    { type: 'power', title: 'POWER BLIP!', text: 'The lights are flickering! Reset the fuse box.', instruction: 'Go to the fuse box on the left wall and press E.', target: 'fuse', duration: 16, reward: 40, penalty: 20, marker: [ -10.15, 1.55, -0.35 ], icon: '⚡' }
  ];

  var BOSS_REVIEW = {
    win: [
      'Not bad, you phone goblins! The quota is toast!',
      'Look at that money! I am almost smiling. Do not tell anyone.',
      'You sold nonsense to imaginary people and it WORKED!',
      'Big Barry is pleased. Now please stop looking at me.'
    ],
    lose: [
      'QUOTA MISSED?! My grandmother sells more than this. And she is a cartoon!',
      'I have seen louder rooms at a library. A silent library. On a holiday!',
      'You call THAT closing? I have seen doors close harder than that!',
      'No quota, no bonus, no mercy! Do it again!'
    ],
    winLowMood: 'You hit the quota, but my mood is still sour. Take the bonus and get out of my sight.',
    heat: 'And why is the heat meter so high? If the police show up again, I am hiding under my desk!'
  };

  return {
    CONFIG: CONFIG,
    CALLERS: CALLERS,
    CHAOS: CHAOS,
    SLOGANS: SLOGANS,
    QUICK_SHOUTS: QUICK_SHOUTS,
    WHITEBOARD_DOODLES: WHITEBOARD_DOODLES,
    BOSS_REVIEW: BOSS_REVIEW,
    PLAYER_COLORS: PLAYER_COLORS,
    PLAYER_NAMES: PLAYER_NAMES,
    DESK_THEMES: DESK_THEMES
  };
});
