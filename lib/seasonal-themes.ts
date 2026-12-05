export type SeasonalTheme = "rose" | "ivory" | "midnight" | "new-year" | "waitangi" | "easter" | "anzac" | "kings-birthday" | "matariki" | "labour-day" | "christmas";

const matarikiDates: Record<number, string> = {
  2022:"06-24",2023:"07-14",2024:"06-28",2025:"06-20",2026:"07-10",
  2027:"06-25",2028:"07-14",2029:"07-06",2030:"06-21",2031:"07-11",
  2032:"07-02",2033:"06-24",2034:"07-07",2035:"06-29",2036:"07-18",
  2037:"07-10",2038:"06-25",2039:"07-15",2040:"07-06",2041:"07-19",
  2042:"07-11",2043:"07-03",2044:"06-24",2045:"07-07",2046:"06-29",
  2047:"07-19",2048:"07-03",2049:"06-25",2050:"07-15",2051:"06-30",2052:"07-02"
};

function key(date: Date): string {
  return date.toISOString().slice(0,10);
}
function utcDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}
function addDays(date: Date, amount: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + amount);
  return result;
}
function observedMonday(date: Date): Date | null {
  const day = date.getUTCDay();
  return day === 6 ? addDays(date, 2) : day === 0 ? addDays(date, 1) : null;
}
function easterSunday(year: number): Date {
  const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4;
  const f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30;
  const i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
  const month=Math.floor((h+l-7*m+114)/31),day=((h+l-7*m+114)%31)+1;
  return utcDate(year,month,day);
}
function firstMonday(year:number,month:number):Date {
  const first=utcDate(year,month,1);
  return addDays(first,(8-first.getUTCDay())%7);
}
function fourthMonday(year:number,month:number):Date {
  return addDays(firstMonday(year,month),21);
}
function observedPairDates(year:number,month:number,firstDay:number,secondDay:number):string[] {
  const first=utcDate(year,month,firstDay),second=utcDate(year,month,secondDay);
  const firstObserved=observedMonday(first),secondObserved=observedMonday(second);
  const dates=[key(first),key(second)];
  if(firstObserved) dates.push(key(firstObserved));
  if(secondObserved) {
    // Consecutive holiday pairs are observed on consecutive weekdays.
    const pairedWeekend=first.getUTCDay()===6||first.getUTCDay()===0;
    dates.push(key(pairedWeekend?addDays(firstObserved||secondObserved,1):secondObserved));
  }
  return dates;
}

/** Returns the New Zealand public-holiday theme for the current NZ calendar date. */
export function getAutomaticTheme(now: Date = new Date()): SeasonalTheme {
  const parts=new Intl.DateTimeFormat("en-NZ",{timeZone:"Pacific/Auckland",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
  const part=(type:string)=>parts.find(item=>item.type===type)?.value||"";
  const year=Number(part("year")),today=`${part("year")}-${part("month")}-${part("day")}`;
  const matches=(dates:string[])=>dates.includes(today);

  const newYear=observedPairDates(year,1,1,2);
  if(matches(newYear)) return "new-year";

  const waitangi=utcDate(year,2,6),waitangiObserved=observedMonday(waitangi);
  if(matches([key(waitangi),...(waitangiObserved?[key(waitangiObserved)]:[])])) return "waitangi";

  const easter=easterSunday(year),goodFriday=addDays(easter,-2),easterMonday=addDays(easter,1);
  if(matches([key(goodFriday),key(easterMonday)])) return "easter";

  const anzac=utcDate(year,4,25),anzacObserved=observedMonday(anzac);
  if(matches([key(anzac),...(anzacObserved?[key(anzacObserved)]:[])])) return "anzac";

  const kings=firstMonday(year,6);
  if(matches([key(kings)])) return "kings-birthday";

  const matariki=matarikiDates[year];
  if(matariki&&today===`${year}-${matariki}`) return "matariki";

  const labour=fourthMonday(year,10);
  if(matches([key(labour)])) return "labour-day";

  const christmas=utcDate(year,12,25),boxing=utcDate(year,12,26);
  const christmasObserved=observedMonday(christmas);
  const boxingObserved=observedMonday(boxing);
  const christmasDates=[key(christmas),key(boxing)];
  if(christmasObserved) christmasDates.push(key(christmasObserved));
  if(boxingObserved) christmasDates.push(key(boxingObserved));
  if(matches(christmasDates)) return "christmas";

  return "rose";
}

export const seasonalThemeLabels: Record<SeasonalTheme,string> = {
  rose:"Signature rose",ivory:"Soft ivory",midnight:"Midnight editorial",
  "new-year":"New Year","waitangi":"Waitangi Day","easter":"Easter",
  anzac:"ANZAC Day","kings-birthday":"King's Birthday","matariki":"Matariki",
  "labour-day":"Labour Day",christmas:"Christmas"
};
