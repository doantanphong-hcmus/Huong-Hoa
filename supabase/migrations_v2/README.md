# Hướng dẫn Migration & Seed Database v2 (`supabase/migrations_v2/` & `supabase/seeds_v2/`)

Bộ SQL này tách riêng hoàn toàn khỏi `supabase/migrations/` (v1) để nhóm chạy thử nghiệm nội bộ bằng Local DB (PGlite) trước. Khi cả nhóm duyệt xong, chỉ cần áp dụng tuần tự các file `.sql` này lên Supabase.

## Thứ tự chạy trên Supabase (khi chốt đưa lên Cloud)

1. Chạy lần lượt 9 file migration trong `supabase/migrations_v2/`:
   - `202612200001_v2_identity_families.sql`
   - `202612200002_v2_billing_subscriptions.sql`
   - `202612200003_v2_genealogy_deceased.sql`
   - `202612200004_v2_memorial_events_menus_prayers.sql`
   - `202612200005_v2_preparations_rsvps.sql`
   - `202612200006_v2_finance_journals_memories_audit.sql`
   - `202612200007_v2_rls_triggers_rpcs.sql`
   - `202612230001_v2_notification_dedup.sql`
   - `202612240001_s4_01_finance_ledger.sql`
2. Chạy seed bắt buộc (Danh mục gói cước & Mẫu văn khấn/công việc):
   - `supabase/seeds_v2/01_catalog_and_templates.sql`
3. *(Tùy chọn cho môi trường staging/dev)* Chạy seed gia đình mẫu & dữ liệu sổ thu chi mẫu:
   - `supabase/seeds_v2/02_demo_5gen_family.sql`
   - `supabase/seeds_v2/03_finance_demo.sql`
4. Trên Supabase thật, bật thêm trigger đồng bộ từ `auth.users` sang `public.user_profiles`:
   ```sql
   CREATE OR REPLACE FUNCTION private.hh_sync_auth_user()
   RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
   BEGIN
     INSERT INTO public.user_profiles (id, email, full_name, email_verified_at)
     VALUES (
       NEW.id,
       NEW.email,
       COALESCE(NULLIF(btrim(NEW.raw_user_meta_data->>'full_name'), ''), split_part(NEW.email, '@', 1)),
       NEW.email_confirmed_at
     )
     ON CONFLICT (id) DO UPDATE SET
       email = EXCLUDED.email,
       email_verified_at = COALESCE(EXCLUDED.email_verified_at, public.user_profiles.email_verified_at),
       updated_at = now();
     RETURN NEW;
   END;
   $$;

   CREATE TRIGGER on_auth_user_synced_v2
     AFTER INSERT OR UPDATE OF email, email_confirmed_at, raw_user_meta_data ON auth.users
     FOR EACH ROW EXECUTE FUNCTION private.hh_sync_auth_user();
   ```

## Tài khoản Preview Nội bộ (Local DB Mode)

Khi chạy backend ở chế độ nội bộ (`DB_MODE=local`, mặc định trên `main` sau khi hợp nhất `S4-00`), hệ thống tự khởi tạo DB tại `server/.local-db/huong-hoa-v2` và nạp sẵn 5 tài khoản demo (mật khẩu chung `HuongHoa@2026`):
- **Trưởng tộc (`owner`):** `truongho@huonghoa.local`
- **Phó ban (`admin`):** `phoban@huonghoa.local`
- **Thủ quỹ (`treasurer`):** `thuquy@huonghoa.local`
- **Biên tập (`editor`):** `bientap@huonghoa.local`
- **Thành viên (`member`):** `conchau@huonghoa.local`

Để xóa sạch và nạp lại DB nội bộ từ đầu:
```bash
npm --prefix server run db:v2:reset
```
