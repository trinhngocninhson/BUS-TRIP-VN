# Xưởng may nhân vật

Các script này tạo ra `Game/assets/people.glb` và `people.webp`. Chỉ cần chạy lại khi muốn sửa khuôn người hay thêm trang phục; build game bình thường không dùng tới.

- Cần: Python với `bpy` (Blender), `numpy`, `scipy`, `Pillow` trong `v/`, và gói npm `ara3d-data@1.4.0` giải nén vào `npm/ara3d-data-1.4.0/`.
- `mk.sh "nu d_pink" "nam tank" …` cắt may từng món (`pants.py`, `tops.py`, `dress.py`, `acc.py`), `go2.sh` ghép vào khuôn người, `pack.py` đóng gói.
- Khuôn người, da, mắt, tóc: MakeHuman, giấy phép CC0 1.0. Trang phục theo mẫu, giày, túi, trang sức: tự dựng trong thư mục này.
