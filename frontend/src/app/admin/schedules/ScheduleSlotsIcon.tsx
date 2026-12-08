import previous from "../../../assets/admin-schedule-slots/previous.svg";
import next from "../../../assets/admin-schedule-slots/next.svg";
import add from "../../../assets/admin-schedule-slots/add.svg";
import edit from "../../../assets/admin-schedule-slots/edit.svg";
import close from "../../../assets/admin-schedule-slots/close.svg";
import search from "../../../assets/admin-schedule-slots/search.svg";
import doctor from "../../../assets/admin-schedule-slots/doctor.svg";
import machine from "../../../assets/admin-schedule-slots/machine.svg";
import selected from "../../../assets/admin-schedule-slots/selected.svg";

const icons = {
  previous,
  next,
  add,
  edit,
  close,
  search,
  doctor,
  machine,
  selected,
};
export function ScheduleSlotsIcon({ name }: { name: keyof typeof icons }) {
  return <img className={`wb-icon wb-icon-${name}`} src={icons[name]} alt="" />;
}

