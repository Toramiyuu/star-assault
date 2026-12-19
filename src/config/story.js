// src/config/story.js
// ALL narrative dialogue as a single exported data object — single source of truth.
// Never hardcode story strings in scene files.

export const CHARACTERS = {
  DARIAN:    { name: 'DARIAN',    color: '#4FC3F7', border: '#4FC3F7' },
  FIGGYKUN:  { name: 'FiGGY-KUN', color: '#81C784', border: '#66BB6A' },
  JOSE:      { name: 'JOSE',      color: '#80DEEA', border: '#00BCD4' },
  ALEX:      { name: 'ALEX',      color: '#FF7043', border: '#FF5722' },
  SYSTEM:    { name: 'SYSTEM',    color: '#B0BEC5', border: '#B0BEC5' },
};

export const PORTRAITS = {
  darian_neutral:     'darian_neutral',
  darian_open:        'darian_open',
  figgykun_normal:    'figgykun_normal',
  figgykun_nervous:   'figgykun_nervous',
  figgykun_scared:    'figgykun_scared',
  figgykun_cracked:   'figgykun_cracked',
  figgykun_defeated:  'figgykun_defeated',
  jose_steady:        'jose_steady',
  jose_bright:        'jose_bright',
  jose_flicker:       'jose_flicker',
  jose_dark:          'jose_dark',
  aax_calm:           'aax_calm',
  aax_smug:           'aax_smug',
  aax_rage:           'aax_rage',
  aax_unhinged:       'aax_unhinged',
};

export const STORY = {
  // ── ACT 0: PROLOGUE ─────────────────────────────────────────────────────
  prologue: [
    'In the FiGGYZ Verse, there is only one question\nthat matters:',
    "What's your score?",
    'The FiGGYZ Empire built the Arena to answer it.\nEvery day. Same seed. Same enemies. Same rules.\nOne run. One number. One truth.',
    'For three seasons, one pilot sat at the top\nof the daily leaderboard.',
    'His name was Darian.',
    'Then one day, with three points separating him\nfrom the all-time record,',
    'his account was locked.\nHis run was voided.\nHis name was removed.',
    "The Empire doesn't explain these things.",
    'Darian spent six months finding out why.',
    'He found out.',
    "Now he's back.",
    "And he's going for the score.",
  ],

  // ── ACT 1: WAVES 1–4 ───────────────────────────────────────────────────
  act1: {
    // Pre-Wave 1: FiGGY-Kun first contact
    wave1: [
      { char: 'FIGGYKUN', portrait: 'figgykun_normal', text: "Oh. Oh no. He's actually back." },
      { char: 'FIGGYKUN', portrait: 'figgykun_normal', text: 'Hello! Welcome back to FiGGYZ Arena!' },
      { char: 'FIGGYKUN', portrait: 'figgykun_normal', text: 'Your account is currently flagged as restricted.' },
      { char: 'FIGGYKUN', portrait: 'figgykun_normal', text: 'I mean. You know that. You clearly know that.' },
      { char: 'FIGGYKUN', portrait: 'figgykun_normal', text: "Can you just... not go for the high score? Just this once?" },
      { char: 'FIGGYKUN', portrait: 'figgykun_normal', text: "He's not stopping." },
      { char: 'FIGGYKUN', portrait: 'figgykun_normal', text: "Okay. Okay, I'm deploying the first wave. I feel terrible about this." },
    ],
    // Pre-Wave 3
    wave3: [
      { char: 'FIGGYKUN', portrait: 'figgykun_beforehelmet', text: "You're really good. Like, genuinely. Your score right now is already top fifty for the day." },
      { char: 'FIGGYKUN', portrait: 'figgykun_beforehelmet', text: 'Under normal circumstances I would be hyping this on FiGGYZ World.' },
      { char: 'FIGGYKUN', portrait: 'figgykun_beforehelmet', text: 'These are not normal circumstances.' },
      { char: 'FIGGYKUN', portrait: 'figgykun_beforehelmet', text: 'I filed a support ticket to Jose. He said it\'s "not a systems issue." Whatever that means.' },
    ],
  },

  // ── ACT 2: BOSS 1 — FiGGY-KUN ──────────────────────────────────────────
  boss1: {
    gateIntro: [
      { char: 'FIGGYKUN', portrait: 'figgykun_normal', text: 'Okay. Official protocol then.' },
      { char: 'FIGGYKUN', portrait: 'figgykun_normal2', text: 'FiGGYZ sanctioned duel field is coming online around you now.' },
      { char: 'FIGGYKUN', portrait: 'figgykun_normal2', text: 'Fly through the challenge gate and we do this properly.' },
    ],
    intro: {
      header: [
        '[ INCOMING TRANSMISSION ]',
        '[ SECTOR 4, FiGGYZ EMPIRE DEFENCE NODE ALPHA ]',
      ],
      card: {
        name: 'FiGGY-KUN',
        title: 'Community Manager, FiGGYZ Empire',
        quote: '"I believe in the FiGGYZ brand"',
        portrait: 'figgykun_normal',
      },
      lines: [
        { char: 'FIGGYKUN', portrait: 'figgykun_helmeton', text: 'You crossed the gate, so this is official now.' },
        { char: 'FIGGYKUN', portrait: 'figgykun_helmettalking2', text: "I still think the leaderboard SHOULD be challenged. That's the whole point of FiGGYZ." },
        { char: 'FIGGYKUN', portrait: 'figgykun_helmeton', text: 'But Alex told me to stop you. So here I am.' },
        { char: 'FIGGYKUN', portrait: 'figgykun_helmettalking2', text: "I'm sorry. I genuinely am. Your build today is incredible by the way." },
      ],
    },
    phase1Taunts: [
      "I'm rooting for you. Professionally I can't say that. But personally.",
      "That crit just now? That's going in my personal highlight reel.",
      "You know your score right now is the highest anyone's posted today? Just saying.",
      "I'm supposed to be stopping you. I'm doing my best. I think.",
      "If you get past me I'm telling everyone I let you through strategically.",
    ],
    phase2Trigger: [
      { char: 'FIGGYKUN', portrait: 'figgykun_scared', text: 'OKAY. New approach. Competitive mode. Engaging competitive mode.' },
      { char: 'FIGGYKUN', portrait: 'figgykun_scared', text: "You want the high score? You want to beat Alex's record? You're going to have to earn it." },
      { char: 'FIGGYKUN', portrait: 'figgykun_scared', text: 'I have been MANAGING THIS COMMUNITY for four years and I have FEELINGS about it.' },
      { char: 'FIGGYKUN', portrait: 'figgykun_scared', text: '...The feelings are mostly anxiety but STILL.' },
    ],
    phase2Taunts: [
      "THE HIGH SCORE BELONGS TO FIGGY'S EMPIRE. Probably. I think.",
      "I've never actually PLAYED the Arena. I just write about it.",
      'My accuracy is 12%. I checked.',
      'Jose is definitely watching this and judging me.',
      "If you post this run score before I'm done being defeated I will be so embarrassed.",
    ],
    defeat: [
      { char: 'FIGGYKUN', video: 'figgykun_helmet_explosion', text: '' },
      { char: 'FIGGYKUN', portrait: 'figgykun_brokenhelmettalk', text: '...Okay. Okay, you got me.' },
      { char: 'FIGGYKUN', portrait: 'figgykun_brokenhelmettalk', text: "For what it's worth, your score right now is the highest any challenger has ever posted reaching this sector. That's not nothing." },
      { char: 'FIGGYKUN', portrait: 'figgykun_brokenhelmettalk', text: "Jose's node is ahead. He built the system that flagged your account. Just so you know who you're dealing with." },
      { char: 'FIGGYKUN', portrait: 'figgykun_brokenhelmettalk', text: 'Go get that high score, Darian.' },
      { char: 'DARIAN', portrait: 'darian_neutral', text: '...I will.' },
    ],
  },

  // ── ACT 3: WAVES 5–8 ───────────────────────────────────────────────────
  act3: {
    // Post-Boss 1 / Pre-Wave 5
    wave5: [
      { char: 'JOSE', portrait: 'jose_talk1', text: 'Your current score puts you in the 99.2nd percentile of all-time daily runs at this stage.' },
      { char: 'JOSE', portrait: 'jose_talk1', text: "FiGGY-Kun's defeat was inefficient but not unexpected. He was never a variable I weighted heavily." },
      { char: 'JOSE', portrait: 'jose_talk1', text: 'You have 94 seconds before you reach my perimeter.' },
      { char: 'DARIAN', portrait: 'darian_neutral', text: 'He talks like the leaderboard thinks.' },
    ],
    // Wave 7
    wave7: [
      { char: 'JOSE', portrait: 'jose_talk1', text: 'You took Crit Cascade at level 4 instead of Spread Cannon. Most pilots take Spread Cannon.' },
      { char: 'JOSE', portrait: 'jose_talk1', text: "Your current score trajectory suggests you will exceed Alex's single-run record by wave 9 if your survival rate holds." },
      { char: 'JOSE', portrait: 'jose_talk1', text: 'The system is designed to prevent that. I am the system.' },
      { char: 'JOSE', portrait: 'jose_talk1', text: 'I find this... more complicated than I expected.' },
    ],
  },

  // ── ACT 4: BOSS 2 — JOSE ───────────────────────────────────────────────
  boss2: {
    intro: {
      header: [
        '[ INCOMING TRANSMISSION ]',
        '[ SECTOR 8, FiGGYZ CORE SYSTEMS NODE ]',
      ],
      card: {
        name: 'JOSE',
        title: 'Chief Technology Officer, FiGGYZ Empire',
        quote: '"The system is working as designed"',
        portrait: 'jose_helmeton',
      },
      lines: [
        { char: 'JOSE', portrait: 'jose_talk1', text: "I designed the scoring system you're trying to top. The enemy patterns you've been surviving. The seeded randomness that gives every player the same run." },
        { char: 'JOSE', portrait: 'jose_talk2', text: 'I also designed the protocol that removed you from the leaderboard six months ago.' },
        { char: 'JOSE', portrait: 'jose_talk1', text: 'I want to be clear: that was not a malfunction. It worked exactly as intended. Pilots approaching Alex\'s record are flagged and removed. It has happened forty-three times. You are number forty-four.' },
        { char: 'JOSE', portrait: 'jose_talk2', text: 'The difference is that forty-three pilots accepted it.' },
        { char: 'JOSE', portrait: 'jose_talk1', text: "Let's see what makes you number forty-four." },
      ],
    },
    phase1Taunts: [
      'Predictable movement pattern. Adjusting enemy positioning.',
      'Your score per second is 7.4% above optimal. Impressive.',
      "You've been practising. Your movement variance is lower than your historical data.",
      "I'm not insulting you. I'm measuring you.",
      "The system doesn't have opinions. Neither do I.",
    ],
    phase2Trigger: [
      { char: 'JOSE', portrait: 'jose_talk2', text: 'You are now in the 99.8th percentile. Recalibrating difficulty.' },
      { char: 'JOSE', portrait: 'jose_talk2', text: 'There are forty-seven players on today\'s leaderboard ahead of where you started. You have passed all of them.' },
      { char: 'JOSE', portrait: 'jose_talk2', text: 'The protocol says I should increase enemy density by 40% and reduce your upgrade quality. I have not done that yet.' },
      { char: 'JOSE', portrait: 'jose_talk2', text: "I'm... gathering more data." },
    ],
    phase2Taunts: [
      "Why haven't you stopped? The others always stopped.",
      'ERROR: Pilot performance exceeds suppression parameters.',
      "You are not playing for fun. I can see it in the data. What are you playing for?",
      'Forty-three pilots. None of them came back. You are the first.',
      'Recalculating. Recalculating.',
    ],
    phase3Trigger: [
      { char: 'JOSE', portrait: 'jose_talk1', text: 'I need to tell you what the FiGGYZ Empire actually protects.' },
      { char: 'JOSE', portrait: 'jose_talk1', text: "It is not the brand. It is not the leaderboard. It is Alex's score." },
      { char: 'JOSE', portrait: 'jose_talk1', text: "Eight years. No one has beaten it. The protocol ensures no one ever will." },
      { char: 'JOSE', portrait: 'jose_talk1', text: "Alex built the Arena because he believed the score doesn't lie. Then he built a system to make sure his score could never be beaten." },
      { char: 'JOSE', portrait: 'jose_talk1', text: 'I have been maintaining that contradiction for four years.' },
      { char: 'JOSE', portrait: 'jose_talk1', text: 'Your score, right now, is higher than his was at this point in his record run.' },
      { char: 'JOSE', portrait: 'jose_talk1', text: 'I am going to finish this fight. But I am not going to activate the suppression protocol.' },
      { char: 'JOSE', portrait: 'jose_talk1', text: "If you beat me, you deserve what's on the other side." },
    ],
    phase3Taunts: [
      'Beat me clean, Darian. No shortcuts.',
      "Alex will know I let you through. I've already decided I don't care.",
      "The score doesn't lie. He taught me that. He should have to live with it.",
      'If you lose here, it resets tomorrow. Come back stronger.',
      'This is the most interesting run in 847 days of Arena data. I mean that.',
    ],
    defeat: [
      { char: 'JOSE', portrait: 'jose_brokentalk1', text: 'You have a 61% probability of posting the new all-time high score.' },
      { char: 'JOSE', portrait: 'jose_brokentalk1', text: 'That is the highest projection this system has ever generated for a challenger.' },
      { char: 'JOSE', portrait: 'jose_brokentalk1', text: 'The scoring system will log this run as proceeding normally. No flags. No suppression.' },
      { char: 'JOSE', portrait: 'jose_brokentalk1', text: 'Go find out if Alex actually believes what he built this for.' },
      { char: 'DARIAN', portrait: 'darian_neutral', text: "And if he doesn't?" },
      { char: 'JOSE', portrait: 'jose_brokentalk1', text: "Then you'll have your answer. And so will he." },
    ],
  },

  // ── ACT 5: WAVE 9 ──────────────────────────────────────────────────────
  act5: {
    wave9: [
      { char: 'ALEX', portrait: 'aax_calm', text: 'I see you, Darian.' },
      { char: 'ALEX', portrait: 'aax_calm', text: "I've been watching since Sector 4." },
      { char: 'ALEX', portrait: 'aax_calm', text: 'FiGGY-Kun told me to. And then he started rooting for you. Very on-brand for him.' },
      { char: 'ALEX', portrait: 'aax_calm', text: "Jose didn't activate the protocol. First time in four years." },
      { char: 'ALEX', portrait: 'aax_calm', text: 'That means something.' },
      { char: 'ALEX', portrait: 'aax_smug', text: "So does the score you're sitting on right now." },
      { char: 'ALEX', portrait: 'aax_smug', text: "Come find me. Let's see what you've really got." },
      { char: 'DARIAN', portrait: 'darian_neutral', text: "He's been watching the whole time." },
      { char: 'DARIAN', portrait: 'darian_neutral', text: '...Good.' },
    ],
  },

  // ── ACT 6: BOSS 3 — ALEX (AAX) ─────────────────────────────────────────
  boss3: {
    intro: {
      header: [
        '[ COMMAND STATION, CORE ]',
        '[ NO TRANSMISSION CODE, DIRECT LINK ]',
      ],
      card: {
        name: 'ALEX',
        title: 'Founder, FiGGYZ Empire\nKnown as: AAX',
        quote: '"The score doesn\'t lie."',
        portrait: 'aax_calm',
      },
      lines: [
        { char: 'ALEX', portrait: 'aax_calm', text: 'AAX. You know how that happened? First broadcast, eight years ago. The intercom garbled my name. Everyone heard "AAX" instead of "Alex."' },
        { char: 'ALEX', portrait: 'aax_calm', text: "I thought it was funny. Never corrected it." },
        { char: 'ALEX', portrait: 'aax_calm', text: "I built FiGGYZ because I wanted to know who was actually the best. Not the richest. Not the most famous. Not the most connected. The best. At this. Today." },
        { char: 'ALEX', portrait: 'aax_calm', text: "Same seed. Same run. Same for everyone. The score doesn't lie." },
        { char: 'ALEX', portrait: 'aax_calm', text: 'Your score right now is the highest any challenger has ever posted reaching this sector.' },
        { char: 'ALEX', portrait: 'aax_calm', text: 'In 847 days of operation, nobody has come close.' },
        { char: 'ALEX', portrait: 'aax_smug', text: "You want the all-time record? You want to knock me off the top of my own leaderboard?" },
        { char: 'ALEX', portrait: 'aax_calm', text: 'Show me you deserve it.' },
      ],
    },
    phase1Taunts: [
      "Good score so far. Don't get comfortable.",
      "You went Laser build? Jose had you pegged for Chaos. He's going to be annoyed.",
      'Nobody has pushed me to Phase 2 in six months. Let\'s see if you can.',
      "The score doesn't lie, Darian. Neither does this fight.",
      "I'm not holding back. This is me curious about you.",
    ],
    phase2Trigger: [
      { char: 'ALEX', portrait: 'aax_smug', text: 'Okay. You got to Phase 2. Last person who did that cried.' },
      { char: 'ALEX', portrait: 'aax_smug', text: "I'm not saying that to be mean. I'm just noting it for context." },
    ],
    phase2Taunts: [
      'STAY HUMBLE LOL.',
      "Your score is going to be incredible today. It's still not going to be mine.",
      "You know I watch every single daily run from up here? EVERY ONE. Yours were always the interesting ones.",
      "FiGGY-Kun is definitely watching this on FiGGYZ World right now. Hi FiGGY-Kun.",
      "Four phases. Pace yourself. Or don't. Be interesting either way.",
    ],
    phase3Trigger: [
      { char: 'ALEX', portrait: 'aax_rage', text: '...' },
      { char: 'ALEX', portrait: 'aax_rage', text: 'Nobody has ever put me here.' },
      { char: 'ALEX', portrait: 'aax_rage', text: 'NOBODY.' },
      { char: 'ALEX', portrait: 'aax_rage', text: "I designed this fight to be the hardest thing in the Arena. Not unwinnable, I'm not cheap, but hard enough that only someone who genuinely deserves the record could get through it." },
      { char: 'ALEX', portrait: 'aax_rage', text: "I didn't think I'd actually have to find out if that was true." },
    ],
    phase3Taunts: [
      'YOUR SCORE RIGHT NOW. DO YOU KNOW WHAT YOUR SCORE IS RIGHT NOW.',
      "I've been at the top of this leaderboard for EIGHT YEARS. Eight.",
      "The score doesn't lie. I built this. I KNOW the score doesn't lie. SO WHY,",
      'Jose. Jose knew, didn\'t he. He knew you were going to make it here.',
      "I'm not angry. I'm, I'm impressed and also I'm angry.",
    ],
    phase4Trigger: [
      { char: 'ALEX', portrait: 'aax_unhinged', text: 'You know what? Let me tell you the truth.' },
      { char: 'ALEX', portrait: 'aax_unhinged', text: 'I flagged your account. I removed your run. Not because you were a threat to the Arena.' },
      { char: 'ALEX', portrait: 'aax_unhinged', text: 'Because I finally saw someone who might actually be good enough. And I panicked.' },
      { char: 'ALEX', portrait: 'aax_unhinged', text: "Eight years. I've been waiting eight years to see if anyone could actually do this. And when you showed up, I got scared." },
      { char: 'ALEX', portrait: 'aax_unhinged', text: "The score doesn't lie. I built the whole thing on that. And I was trying to make the score lie. For me." },
      { char: 'ALEX', portrait: 'aax_unhinged', text: 'JOSE LET YOU THROUGH. FiGGY-KUN ROOTED FOR YOU. Even my own people couldn\'t stop you.' },
      { char: 'ALEX', portrait: 'aax_unhinged', text: "So, FULL SEND. Come on. TAKE THE RECORD. If you can." },
    ],
    phase4Taunts: [
      "COME ON DARIAN LET'S GO.",
      "SHOW ME THE SCORE. SHOW ME WHAT YOU'VE GOT.",
      "If you beat me I'm putting your name at the top and leaving it there. PROPERLY this time.",
      'I built the eye lasers. I designed the mouth cannon. Getting beaten by my own weapons is EXTREMELY on brand.',
      'FULL SEND. FULL SEND. I MEAN IT.',
    ],
    defeat: [
      { char: 'ALEX', portrait: 'aax_unhinged', text: 'Ha.' },
      { char: 'ALEX', portrait: 'aax_calm', text: '...There it is.' },
    ],
  },

  // ── ACT 7: ENDING ──────────────────────────────────────────────────────
  ending: {
    scoreReveal: [
      { char: 'ALEX', portrait: 'aax_calm', text: 'You want to know the score?' },
      { char: 'ALEX', portrait: 'aax_calm', text: 'One point.' },
      { char: 'ALEX', portrait: 'aax_calm', text: 'Eight years.' },
      { char: 'ALEX', portrait: 'aax_calm', text: 'One point.' },
      { char: 'ALEX', portrait: 'aax_calm', text: "The score doesn't lie." },
      { char: 'ALEX', portrait: 'aax_calm', text: 'Welcome to the top of the leaderboard, Darian.' },
      { char: 'ALEX', portrait: 'aax_calm', text: "...Don't get comfortable. I'm running tomorrow." },
    ],
    darian: [
      { char: 'DARIAN', portrait: 'darian_open', text: 'So is everyone else.' },
      { char: 'DARIAN', portrait: 'darian_open', text: "That's the point, right?" },
      { char: 'DARIAN', portrait: 'darian_open', text: 'Same seed tomorrow. See you there.' },
    ],
  },

  // ── EPILOGUE ────────────────────────────────────────────────────────────
  epilogue: [
    "Darian's run was posted to the all-time leaderboard.",
    'FiGGY-Kun announced it on FiGGYZ World\nbefore the score screen had finished loading.\nHis post got 847 reactions.\nHe cried a little. He didn\'t tell anyone.',
    'Jose filed the run as "system nominal."\nHe removed the suppression protocol from the codebase\nthat same night.\nHe didn\'t tell anyone that either.',
    'Alex ran the next day.\nHe came in second.',
    "He didn't change anything about the Arena.",
    "He didn't need to.",
    "The score doesn't lie.",
  ],
};
