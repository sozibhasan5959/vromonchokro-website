import {
  Baby, Bath, BedDouble, Check, Cigarette, Coffee, DoorOpen, Fan, Flame, Lock, Mountain, Refrigerator, ShieldCheck, Shirt, ShowerHead,
  Sofa, SquareParking, Sunrise, Trees, Tv, UtensilsCrossed, Waves, Wifi, Zap, Snowflake, type LucideIcon,
} from 'lucide-react';

/** A fitting icon for an amenity typed by staff in Bangla or English ("AC", "গরম পানি", "Lake view" ...). */
const MAP: [RegExp, LucideIcon][] = [
  [/(\bac\b|a\/c|air.?con|এসি|শীতাতপ)/i, Snowflake],
  [/(wi.?fi|internet|ওয়াই.?ফাই|ইন্টারনেট)/i, Wifi],
  [/(\btv\b|television|টিভি|টেলিভিশন)/i, Tv],
  [/(hot water|geyser|shower|গরম পানি|গিজার|শাওয়ার)/i, ShowerHead],
  [/(bath|toilet|washroom|commode|বাথ|টয়লেট|ওয়াশরুম|কমোড)/i, Bath],
  [/(sea|lake|river|haor|pool|swim|সমুদ্র|লেক|নদী|হাওর|সুইমিং|পুল)/i, Waves],
  [/(hill|mountain|valley|পাহাড়|ভ্যালি)/i, Mountain],
  [/(garden|forest|tree|বাগান|গাছ|বন)/i, Trees],
  [/(balcony|view|terrace|deck|বারান্দা|ব্যালকনি|ভিউ|ডেক|ছাদ)/i, Sunrise],
  [/(breakfast|meal|food|lunch|dinner|restaurant|bbq|খাবার|নাস্তা|সকালের|রেস্টুরেন্ট|বারবিকিউ)/i, UtensilsCrossed],
  [/(tea|coffee|kettle|চা|কফি|কেটলি)/i, Coffee],
  [/(fridge|refrigerator|ফ্রিজ)/i, Refrigerator],
  [/(fan|ফ্যান)/i, Fan],
  [/(parking|পার্কিং)/i, SquareParking],
  [/(generator|ips|power|electric|charging|জেনারেটর|আইপিএস|বিদ্যুৎ|চার্জ)/i, Zap],
  [/(locker|safe|লকার)/i, Lock],
  [/(security|cctv|guard|নিরাপত্তা|সিসিটিভি)/i, ShieldCheck],
  [/(towel|toiletr|soap|তোয়ালে|সাবান)/i, Shirt],
  [/(sofa|sitting|lounge|সোফা|বসার)/i, Sofa],
  [/(bonfire|campfire|fire|আগুন|ক্যাম্পফায়ার)/i, Flame],
  [/(kid|child|baby|শিশু|বাচ্চা)/i, Baby],
  [/(smok|ধূমপান)/i, Cigarette],
  [/(bed|খাট|বেড)/i, BedDouble],
  [/(private|entrance|door|প্রাইভেট|দরজা)/i, DoorOpen],
];

export function amenityIcon(text: string): LucideIcon {
  return MAP.find(([re]) => re.test(text))?.[1] || Check;
}

export function AmenityItem({ text, className }: { text: string; className?: string }) {
  const Icon = amenityIcon(text);
  return (
    <li className={className ?? 'flex items-start gap-2.5 text-sm text-ink-800'}>
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-forest-50 text-forest-700"><Icon className="size-4" /></span>
      <span className="pt-1.5">{text}</span>
    </li>
  );
}
