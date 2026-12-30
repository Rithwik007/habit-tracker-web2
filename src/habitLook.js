import {
  AlarmClock, Apple, BedDouble, Bike, BookOpen, Brain, Code, Dumbbell, Egg, Flower2, Footprints, Globe, GraduationCap,
  HandCoins, Heart, Languages, ListTodo, Moon, Music, PenLine, Salad, ShowerHead, Smartphone, Sparkles, Sun, Target, GlassWater, Users
} from 'lucide-react';

// The first match wins, so the more specific words come first
const SYMBOLS = [
  [/sunscreen|spf|sunlight/i, Sun], [/wak(e|ing)|alarm|get up/i, AlarmClock], [/screen|phone|social|insta|scroll/i, Smartphone],
  [/shower|bath/i, ShowerHead], [/skin|face|hair|groom|teeth|brush/i, Sparkles], [/sleep|bed ?time/i, BedDouble], [/night/i, Moon],
  [/water|drink|hydrat/i, GlassWater], [/gym|workout|exercise|push.?up|lift|train|fitness/i, Dumbbell], [/run|walk|steps|jog/i, Footprints], [/cycl|bike/i, Bike],
  [/read|book|pages/i, BookOpen], [/goal|vision|focus/i, Target], [/plan|to.?do|schedule|organi/i, ListTodo], [/journal|write|diary|notes/i, PenLine],
  [/dsa|cod(e|ing)|program|leetcode|develop/i, Code], [/web|english news/i, Globe], [/college|study|class|exam|learn|homework/i, GraduationCap],
  [/language|english|spanish|hindi|telugu/i, Languages], [/meditat|mind|breath/i, Brain], [/stretch|yoga/i, Flower2], [/music|guitar|piano|sing/i, Music],
  [/parent|family|mom|dad|friend|call/i, Users], [/money|spend|sav(e|ing)|budget/i, HandCoins], [/egg|chicken|protein/i, Egg],
  [/junk|sugar|oat|meal|diet|salad|breakfast/i, Salad], [/fruit|eat|food|bread/i, Apple], [/grat|pray|love|kind/i, Heart]
];

/** A habit's symbol: from its name, else its emoji, else its first letter. */
export function symbolFor({ name = '', icon }) {
  const Icon = SYMBOLS.find(([words]) => words.test(name))?.[1];
  if (Icon) return { Icon };
  return { text: icon && !/^\w+$/.test(icon) && icon !== '⭐' ? icon : (name.trim()[0] || '?').toUpperCase() };
}

/** The eight habit colours, as in base.css; the meadow paints its flowers with them. */
export const HUES = ['#ff8f73', '#ffd166', '#84e0ac', '#7ccdf4', '#c6adff', '#ffa3c7', '#d0e874', '#ffb56b'];

/** A number that stays with the habit wherever it is shown. */
export function seedOf(habit) {
  const id = String(habit._id || habit.id || habit.name || '');
  let sum = 7;
  for (const c of id) sum = (sum * 31 + c.charCodeAt(0)) >>> 0;
  return (sum ^ (sum >>> 9)) >>> 0;
}
export const hueOf = (habit) => `hue-${seedOf(habit) % 8}`;
