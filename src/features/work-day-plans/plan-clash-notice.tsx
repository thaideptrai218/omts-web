import { Button } from "@/components/ui/button";
import { clashText, type PlanClashes } from "./plan-clashes";
import type { DraftPerson } from "./plan-draft";
import s from "./work-day-plans.module.css";

/** The chosen people who already work at that time: those switched "Đã đồng ý" (the API would refuse them) and those who only get an invitation. */
export function clashingPeople(invites: ReadonlyMap<string, DraftPerson>, clashes: PlanClashes) {
  const busy = [...invites.values()].flatMap((person) => { const clash = clashes.get(person.id); return clash ? [{ person, clash }] : []; });
  return { behalf: busy.filter((item) => item.person.behalf), invited: busy.filter((item) => !item.person.behalf) };
}
export const behalfClashProblem = (names: readonly string[]) => `Không xác nhận thay được cho ${names.join(", ")} vì trùng giờ với kế hoạch khác. Tắt "Đã đồng ý", bỏ chọn hoặc đổi giờ.`;

/** The warning about people who already work at that time, with the way out for those switched "Đã đồng ý": `onInviteOnly` switches them back to a plain invitation. */
export function PlanClashNotice({ invites, clashes, onInviteOnly }: { invites: ReadonlyMap<string, DraftPerson>; clashes: PlanClashes; onInviteOnly(ids: readonly string[]): void }) {
  const { behalf, invited } = clashingPeople(invites, clashes);
  if (!behalf.length && !invited.length) return null;
  return <section className={s.clashNotice} role={behalf.length ? "alert" : "status"} aria-label="Người trùng giờ">
    <strong>{behalf.length + invited.length} người đã chọn có kế hoạch trùng giờ</strong>
    <ul>{[...behalf, ...invited].map(({ person, clash }) => <li key={person.id}>{person.name}: {clashText(clash)}. {person.behalf ? "Không xác nhận thay được." : "Chỉ gửi được lời mời; họ chỉ nhận được khi hết trùng giờ."}</li>)}</ul>
    {behalf.length > 0 && <>
      <p>Chuyển những người này sang chỉ gửi lời mời, bỏ chọn họ hoặc đổi giờ của kế hoạch.</p>
      <div><Button className="w-auto" type="button" variant="secondary" onClick={() => onInviteOnly(behalf.map((item) => item.person.id))}>Chuyển {behalf.length} người sang chỉ gửi lời mời</Button></div>
    </>}
  </section>;
}
