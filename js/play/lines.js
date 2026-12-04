/* Narrator lines for Speechify's John Davies.
   Warm, confident, a classy casino host. One mp3 per id:
   /audio/narration/<id>.mp3
   The readable script and the batch sheet are generated beside the audio. */
(function (global) {
  "use strict";

  var LINES = [
    ["welcome", "Welcome in. The shoe is shuffled, the rail is full, and the night is yours."],
    ["welcome-back", "Good to see you again. Same rules as always. Leave while you are ahead."],
    ["age", "Play money only. Twenty-one and over. These chips do not cash out, and that is the point."],
    ["sit-vegas", "Vegas, for the demo. One hundred hands. Play them however you like."],
    ["sit-atlantic", "Atlantic City. A little louder, a little richer. The walk-away rule came with you."],
    ["sit-singapore", "Marina Bay. Quiet room. Let the cards do the talking, and leave when the goal arrives."],
    ["sit-macau", "Macau. Bigger units, same nerve. The goal is still the moment you stand up."],
    ["sit-montecarlo", "Monte Carlo. If you can leave this room on time, you can leave any room on time."],
    ["deal", "Cards are out."],
    ["squeeze", "Squeeze it. Slowly. Make the table wait."],
    ["player-win", "Player. Clean."],
    ["banker-win", "Banker. There it is."],
    ["tie", "A tie. Everyone's stake stays where it is."],
    ["dragon", "Dragon seven. Forty to one. Breathe."],
    ["panda", "Panda eight. That is the one you tell them about."],
    ["push", "A push. Your money comes home."],
    ["lose", "Not that one. The next bet is already written."],
    ["big-win", "Look at that. Take a second with it."],
    ["streak-3", "Three in a row. Enjoy it. Do not rename the plan."],
    ["streak-5", "Five straight. The table is listening. So is your stop."],
    ["streak-8", "Eight in a row. Charming. The goal is still the goal."],
    ["near-miss", "One point. That is the whole game."],
    ["natural", "A natural. No third card. No debate."],
    ["goal-hit", "That is the goal. Walk away now, and the night pays you for it."],
    ["walk-away", "Walk away now. You hit your goal."],
    ["walk-bonus", "You left on time. Bonus chips, and my respect. That is the whole game."],
    ["stop-loss", "The stop is in. Walking here is a win. The losses end on this hand."],
    ["bust", "The bank is gone. Take the refill. Next time, leave before the table asks."],
    ["refill", "A fresh rail. Same promise. The door out is the valuable one."],
    ["early-leave", "You can stand up. There is no bonus for leaving before the goal."],
    ["chased", "You stayed past the moment. The bonus does not follow you out now."],
    ["new-shoe", "New shoe. The count goes back to zero. So does the story."],
    ["count-right", "Count is right. The pig approves."],
    ["count-wrong", "Not quite. I have put the count right. The next hand starts clean."],
    ["pig-pop", "Five correct. The pig is done. Ka-boink."],
    ["level-up", "Level up. The room gets a little quieter when you walk in."],
    ["daily-bonus", "Your daily chips are on the rail. Come back tomorrow and they will be here again."],
    ["daily-done", "Daily challenge, done. That is how a habit sounds."],
    ["premium", "The full game is open. Every room, every strategy, and the badges that go with them."],
    ["paywall", "The demo is a hundred hands. The full game keeps the shoe going."],
    ["demo-warn", "Twenty hands left in the demo. The table does not have to close."],
    ["demo-end", "That was the free demo. The full game is the rest of the night."],
    ["martingale-heat", "The double is getting tall. The table limit is the limit. Respect it."],
    ["recap", "There is your night. Win or lose, you can see the shape of it."],
    ["locked-casino", "That room is in the full game. The demo stays here in Vegas."],
    ["quiz-pass", "You know the next bet. Gold is paying attention."],
    ["quiz-fail", "Close. Look at the ladder once more, then ask me again."],
    ["cap", "The free bonus cap is full for today. Winnings are still yours. Vegas does not close."],

    ["badge-flat-banker-bronze", "Bronze, Flat bet. Five disciplined nights. That is how a professional starts."],
    ["badge-flat-banker-silver", "Silver, Flat bet. Three times you stood up at the goal. I am impressed."],
    ["badge-flat-banker-gold", "Gold, Flat bet. You know the bet, and you have kept it for ten nights."],
    ["badge-flat-banker-master", "Master, Flat bet. Twenty clean hands, and you still walked at the goal. That is the long sit."],

    ["badge-flat-player-bronze", "Bronze, Flat Player. Five nights on the same unit. No wobble."],
    ["badge-flat-player-silver", "Silver, Flat Player. Three walk-aways. Player's side, banker's nerve."],
    ["badge-flat-player-gold", "Gold, Flat Player. Ten disciplined sessions, and you passed the quiz. Well done."],
    ["badge-flat-player-master", "Master, Flat Player. Twenty verified hands, then you stood up at the goal. Nerve, kept."],

    ["badge-martingale-bronze", "Bronze, Martingale. Five sessions, and you followed the double without inventing a sixth rule."],
    ["badge-martingale-silver", "Silver, Martingale. Three times you took the win and left. That is the hard part."],
    ["badge-martingale-gold", "Gold, Martingale. You can call the next bet in your sleep, and you have the nights to prove it."],
    ["badge-martingale-master", "Master, Martingale. Six losses, and you did not break the table limit, and you did not break. I respect that."],

    ["badge-paroli-bronze", "Bronze, Paroli. Five sessions of pressing the win, and only the win."],
    ["badge-paroli-silver", "Silver, Paroli. Three goals, taken. You let the parlay end."],
    ["badge-paroli-gold", "Gold, Paroli. The ladder is yours, and so are ten clean nights."],
    ["badge-paroli-master", "Master, Paroli. Three full progressions in one night. You took the press all the way, three times."],

    ["badge-fibonacci-bronze", "Bronze, Fibonacci. Five sessions on the spiral. Forward one, back two."],
    ["badge-fibonacci-silver", "Silver, Fibonacci. Three walk-aways. The spiral did not keep you in the chair."],
    ["badge-fibonacci-gold", "Gold, Fibonacci. You know where two steps back lands, and you have ten nights of proof."],
    ["badge-fibonacci-master", "Master, Fibonacci. Fifteen true hands, and you left at the goal or the stop. The spiral closed."],

    ["badge-1326-bronze", "Bronze, one three two six. Five disciplined sessions. The ladder, kept."],
    ["badge-1326-silver", "Silver, one three two six. Three times you cashed the night at the goal."],
    ["badge-1326-gold", "Gold, one three two six. You can name the next rung, and you have done the work."],
    ["badge-1326-master", "Master, one three two six. You won the six. The whole ladder, completed. Beautiful."],

    ["badge-dalembert-bronze", "Bronze, D'Alembert. Five sessions. One unit up, one unit down, no heroics."],
    ["badge-dalembert-silver", "Silver, D'Alembert. Three walk-aways. You let the system come home."],
    ["badge-dalembert-gold", "Gold, D'Alembert. Ten clean nights, and you know the next unit cold."],
    ["badge-dalembert-master", "Master, D'Alembert. Up four units, then all the way back to one. You brought it home."],

    ["badge-oscar-bronze", "Bronze, Oscar's Grind. Five nights. One unit for the cycle, then you reset."],
    ["badge-oscar-silver", "Silver, Oscar's Grind. Three walk-aways. You closed the night, not only the cycle."],
    ["badge-oscar-gold", "Gold, Oscar's Grind. Ten nights, and you know when a raise would overshoot the cycle."],
    ["badge-oscar-master", "Master, Oscar's Grind. Three cycles won, then you left at the goal."],

    ["badge-round-bronze", "Bronze, on the round system. Five nights of Brad's grind. A unit won, then reset."],
    ["badge-round-silver", "Silver, round system. Three times you closed the night at the goal. That is the brand."],
    ["badge-round-gold", "Gold, round system. You can finish a round without overshooting it, and you have ten sessions behind you."],
    ["badge-round-master", "Master, round system. Three winning rounds, and you walked at the goal. Oscar would stand up too."],

    ["badge-walkaway-bronze", "Bronze, on the walk-away. Five nights you left when the plan said leave."],
    ["badge-walkaway-silver", "Silver. Three times the goal was enough, and you stood up."],
    ["badge-walkaway-gold", "Gold. You know when the night is over, and you have ten sessions to show it."],
    ["badge-walkaway-master", "Master of the walk-away. Twenty hands, then you left at the goal. That is the book."]
  ];

  var byId = {};
  LINES.forEach(function (row) { byId[row[0]] = row[1]; });

  var api = { LINES: LINES, byId: byId, text: function (id) { return byId[id] || ""; } };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.WabLines = api;
})(typeof window !== "undefined" ? window : globalThis);
