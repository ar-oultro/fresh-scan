import { FujiPageLoader } from "@/components/ui/FujiLoading";

export default function Loading() {
  return (
    <div className="py-10">
      <FujiPageLoader
        message="Đang tải màn hình..."
        subtext="Hệ thống quản lý HSD FujiMart"
      />
    </div>
  );
}
