"use client";
import { Select } from "@/components/ui";
import { MAX_ADULTS_PER_ROOM, MAX_CHILDREN_PER_ROOM, MAX_ROOMS, type Room } from "@/lib/pricing-types";

/**
 * Travellers and rooms as dropdowns: number of rooms → per room adults + children → per child "with bed (CWB)" or
 * "without bed (CNB)" (only shown once children > 0). Stored as rooms[] counts (adults, CWB, CNB per room).
 */
const ADULTS = Array.from({ length: MAX_ADULTS_PER_ROOM }, (_, k) => k + 1);
const CHILDREN = Array.from({ length: MAX_CHILDREN_PER_ROOM + 1 }, (_, k) => k);
type Kind = "cwb" | "cnb";

const newRoom = (): Room => ({ adults: 2, childrenWithBed: 0, childrenNoBed: 0 });
/** One entry per child, CWB first (a room only stores the two counts). */
const kidsOf = (r: Room): Kind[] => [...Array<Kind>(r.childrenWithBed).fill("cwb"), ...Array<Kind>(r.childrenNoBed).fill("cnb")];
const fromKids = (r: Room, kids: Kind[]): Room => ({
  ...r,
  childrenWithBed: kids.filter((k) => k === "cwb").length,
  childrenNoBed: kids.filter((k) => k === "cnb").length,
});

export function RoomsPicker({ rooms, onChange }: { rooms: Room[]; onChange: (rooms: Room[]) => void }) {
  const setRoom = (i: number, r: Room) => onChange(rooms.map((x, j) => (j === i ? r : x)));
  const setRoomCount = (n: number) =>
    onChange(n > rooms.length ? [...rooms, ...Array.from({ length: n - rooms.length }, newRoom)] : rooms.slice(0, n));

  /** More children: new ones start "with bed" (change per child); fewer: the last ones are removed. */
  const setChildren = (i: number, n: number) => {
    const kids = kidsOf(rooms[i]);
    while (kids.length > n) kids.pop();
    while (kids.length < n) kids.push("cwb");
    setRoom(i, fromKids(rooms[i], kids));
  };
  const setKid = (i: number, c: number, kind: Kind) => {
    const kids = kidsOf(rooms[i]);
    kids[c] = kind;
    setRoom(i, fromKids(rooms[i], kids));
  };

  const adults = rooms.reduce((s, r) => s + r.adults, 0);
  const kids = rooms.reduce((s, r) => s + r.childrenWithBed + r.childrenNoBed, 0);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <p className="font-medium">Travellers and rooms</p>
        <label className="flex items-center gap-2 text-sm text-muted">
          Rooms
          <Select value={rooms.length} onChange={(e) => setRoomCount(Number(e.target.value))} className="w-20" aria-label="Number of rooms">
            {Array.from({ length: MAX_ROOMS }, (_, k) => k + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </Select>
        </label>
        <span className="text-sm text-muted">
          · {adults} adult{adults === 1 ? "" : "s"}{kids ? ` + ${kids} child${kids === 1 ? "" : "ren"}` : ""}
        </span>
      </div>

      <div className="divide-y divide-border rounded-md border border-border">
        {rooms.map((r, i) => {
          const list = kidsOf(r);
          return (
            <div key={i} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-3 py-2.5">
              <span className="w-16 font-medium">Room {i + 1}</span>
              <label className="flex items-center gap-2 text-sm text-muted">
                Adults
                <Select value={r.adults} onChange={(e) => setRoom(i, { ...r, adults: Number(e.target.value) })} className="w-16" aria-label={`Room ${i + 1} adults`}>
                  {ADULTS.map((n) => <option key={n} value={n}>{n}</option>)}
                </Select>
              </label>
              <label className="flex items-center gap-2 text-sm text-muted">
                Children
                <Select value={list.length} onChange={(e) => setChildren(i, Number(e.target.value))} className="w-16" aria-label={`Room ${i + 1} children`}>
                  {CHILDREN.map((n) => <option key={n} value={n}>{n}</option>)}
                </Select>
              </label>
              {list.map((k, c) => (
                <label key={c} className="flex items-center gap-2 text-sm text-muted">
                  Child {c + 1}
                  <Select value={k} onChange={(e) => setKid(i, c, e.target.value as Kind)} className="w-auto" aria-label={`Room ${i + 1} child ${c + 1} bed`}>
                    <option value="cwb">With bed (CWB)</option>
                    <option value="cnb">Without bed (CNB)</option>
                  </Select>
                </label>
              ))}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted">
        CWB = child gets an extra bed; CNB = child shares the parents&apos; bed (usually small kids).
        A 3rd adult in a room gets the hotel&apos;s triple rate, and each adult after that an extra bed.
      </p>
    </div>
  );
}
