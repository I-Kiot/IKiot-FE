// Nhóm quyền theo nghiệp vụ (2026-12-02): mỗi nghiệp vụ nằm trọn một nhóm, quyền dành cho quản lý
// mang `level: 'manager'` thay vì bị tách sang một nhóm "Quản lý" riêng. Một ô có thể bật nhiều mã.
import type { LucideIcon } from 'lucide-react'
import { BarChart3, Factory, Package, ShoppingBag, Store, Truck, Users, Wallet } from 'lucide-react'

export type PermissionItem = {
  /** Các mã `resource:action` ô này bật/tắt cùng lúc. */
  keys: string[]
  label: string
  /** Gợi ý dưới tên quyền. */
  hint?: string
  /** Bật kèm khi tick ô (quyền xem để vào được màn hình), không gỡ khi bỏ tick. */
  requires?: string[]
  /** Quyền dành cho quản lý: màn Phân quyền gắn nhãn "Quản lý". */
  level?: 'manager'
}

export type PermissionBlock = {
  title: string
  items: PermissionItem[]
}

export type PermissionSection = {
  id: string
  title: string
  summary: string
  icon: LucideIcon
  blocks: PermissionBlock[]
}

/*
 * Không hiện ở đâu (bỏ nhóm "Khác" 2026-12-02): `sales_channels:*`, `fulfillments:*`, `users:assign_role`,
 * `users:create_staff`. BE không kiểm tra mã nào trong số đó, nên tick vào không đổi được gì.
 * Khi một route bắt đầu kiểm tra chúng, thêm ô vào nhóm đúng nghiệp vụ.
 */

/** Quyền nền tự thêm khi lưu. */
export const ALWAYS_ON_PERMISSIONS: { key: string; label: string }[] = [
  { key: 'inventory:read', label: 'xem tồn kho' },
  { key: 'holidays:read', label: 'xem ngày lễ' },
  { key: 'schedules:read', label: 'xem lịch làm của mình' },
]

const ORDERS_READ = ['orders:read']
const RETURNS_READ = ['returns:read']
const PROMOTIONS_READ = ['promotions:read']
const PRODUCTION_READ = ['production_requests:read']
const STOCK_READ = ['stock_movement:read']
const SUPPLIERS_READ = ['suppliers:read']

/*
 * Nhóm Báo cáo (2026-12-17): `reports:read` cũ mở mọi màn báo cáo một lượt, nay mỗi màn một quyền.
 * Một route `/stats/*` nhận quyền của mọi màn gọi nó, nên bật một ô chỉ mở đúng màn đó.
 */
const REPORT_SECTION: PermissionSection = {
  id: 'reports',
  title: 'Báo cáo',
  summary: 'Tổng quan, Thống kê và từng báo cáo trong menu Báo cáo.',
  icon: BarChart3,
  blocks: [
    {
      title: 'Tổng quan & Thống kê',
      items: [
        { keys: ['reports:dashboard'], label: 'Xem Tổng quan', level: 'manager' },
        { keys: ['reports:statistics'], label: 'Xem Thống kê', level: 'manager' },
      ],
    },
    {
      title: 'Xem báo cáo',
      items: [
        { keys: ['reports:summary'], label: 'Tổng hợp', level: 'manager' },
        { keys: ['reports:staff'], label: 'Nhân viên', level: 'manager' },
        { keys: ['reports:sales_journal'], label: 'Sổ doanh thu', level: 'manager' },
        // `cash_flows:read` mở `GET /cash-flows`, cùng dữ liệu với Sổ thu chi.
        { keys: ['reports:cashflow', 'cash_flows:read'], label: 'Sổ thu chi', level: 'manager' },
        { keys: ['reports:unreconciled'], label: 'Đối soát tiền', level: 'manager' },
        { keys: ['reports:inventory_movement'], label: 'Nhập – xuất – tồn', level: 'manager' },
        { keys: ['reports:debts'], label: 'Công nợ', level: 'manager' },
      ],
    },
  ],
}

export const PERMISSION_SECTIONS: PermissionSection[] = [
  {
    id: 'sales',
    title: 'Bán hàng',
    summary: 'Đơn hàng, hoàn hàng, khách hàng và khuyến mãi.',
    icon: ShoppingBag,
    blocks: [
      {
        title: 'Đơn hàng',
        items: [
          { keys: ['orders:read'], label: 'Xem đơn của chi nhánh mình' },
          {
            keys: ['orders:create', 'promotions:calculate', 'promotions:apply'],
            label: 'Tạo đơn',
            hint: 'Đơn tạo tay và bán tại quầy - gồm áp khuyến mãi. Xem / thêm khách là quyền mặc định của mọi nhân viên',
            requires: ['orders:read', 'promotions:read'],
          },
          { keys: ['orders:pay_offline'], label: 'Thu tiền mặt tại quầy', requires: ORDERS_READ },
          {
            keys: ['orders:view_all'],
            label: 'Xem đơn của mọi chi nhánh',
            requires: ORDERS_READ,
            level: 'manager',
          },
          {
            keys: ['orders:update'],
            label: 'Sửa và huỷ đơn',
            hint: 'Sửa dòng hàng, đổi người phụ trách, độ ưu tiên, trạng thái và huỷ đơn',
            requires: ORDERS_READ,
            level: 'manager',
          },
        ],
      },
      {
        title: 'Hoàn hàng',
        items: [
          { keys: ['returns:read'], label: 'Xem phiếu hoàn hàng' },
          {
            keys: ['returns:create'],
            label: 'Tạo phiếu hoàn hàng',
            hint: 'Người phụ trách đơn luôn tạo được cho đơn của mình',
            requires: ['orders:read', 'returns:read'],
          },
          {
            keys: ['returns:inspect', 'returns:cancel'],
            label: 'Kiểm và huỷ phiếu hoàn hàng',
            hint: 'Quyết định hàng hoàn nhập lại kho hay vào kho hỏng',
            requires: RETURNS_READ,
            level: 'manager',
          },
        ],
      },
      {
        title: 'Khách hàng',
        items: [
          { keys: ['customers:update'], label: 'Sửa thông tin khách hàng' },
          { keys: ['customers:delete'], label: 'Xoá khách hàng', level: 'manager' },
        ],
      },
      {
        title: 'Khuyến mãi',
        items: [
          { keys: ['promotions:read'], label: 'Xem danh sách khuyến mãi' },
          {
            keys: ['promotions:create', 'promotions:update', 'promotions:delete'],
            label: 'Quản lý khuyến mãi',
            hint: 'Tạo, sửa, xoá chương trình khuyến mãi',
            requires: PROMOTIONS_READ,
            level: 'manager',
          },
        ],
      },
    ],
  },
  {
    id: 'cash',
    title: 'Thu ngân & tiền',
    summary: 'Két tiền, ca thu ngân, tiền shipper nộp lại và trả công nợ.',
    icon: Wallet,
    blocks: [
      {
        title: 'Két tiền',
        items: [
          {
            keys: ['cash_drawers:report'],
            label: 'Nhận ca và bàn giao ca',
            hint: 'Ghi phiếu nhận ca, báo cáo cuối ca và bàn giao két cho người ca sau',
          },
          {
            keys: ['cash_drawers:open'],
            label: 'Mở két đầu ngày',
            hint: 'Đếm tiền đầu ngày và mở két cho chi nhánh',
          },
          {
            // Tách khỏi "Mở két" 2026-12-02: `finalize` còn mở lại két đã chốt, xoá các dòng sổ thu chi ghi lúc chốt.
            keys: ['cash_drawers:finalize'],
            label: 'Chốt két và mở lại két',
            hint: 'Đếm lại và chốt két cuối ngày; mở lại két chốt nhầm trong ngày',
            // Chốt két của ca người khác làm cần xem được mọi két của chi nhánh, không chỉ két mình đứng.
            requires: ['cash_drawers:read'],
            level: 'manager',
          },
          {
            keys: ['cash_drawers:read'],
            label: 'Xem mọi ca thu ngân của chi nhánh',
            level: 'manager',
          },
        ],
      },
      {
        title: 'Tiền',
        items: [
          {
            keys: ['orders:confirm_cash'],
            label: 'Xác nhận tiền shipper nộp lại',
            hint: 'Bước cuối của đơn thu tiền mặt khi giao',
            requires: ORDERS_READ,
            level: 'manager',
          },
          {
            keys: ['suppliers:pay_debt'],
            label: 'Trả công nợ nhà cung cấp / xưởng',
            requires: SUPPLIERS_READ,
            level: 'manager',
          },
        ],
      },
    ],
  },
  REPORT_SECTION,
  {
    id: 'shipping',
    title: 'Vận chuyển & kho',
    summary: 'Đóng đơn, giao cho đơn vị vận chuyển hoặc shipper, xuất / nhập / chuyển kho.',
    icon: Truck,
    blocks: [
      {
        title: 'Đóng đơn & xuất kho',
        items: [
          {
            keys: ['orders:pack'],
            label: 'Đóng đơn tại kho',
            hint: 'Khoá hàng cho đơn; không sửa được giá hay dòng hàng',
            requires: ORDERS_READ,
          },
          { keys: ['orders:ship'], label: 'Bắt đầu vận chuyển (trừ tồn kho)', requires: ORDERS_READ },
        ],
      },
      {
        title: 'Giao hàng',
        items: [
          {
            keys: ['shipments:create', 'shipments:update', 'shipments:read'],
            label: 'Điều phối giao hàng',
            hint: 'Giao cho ĐVVC / gán và đổi shipper, ghi nhật trình, báo giao không thành, xem mọi lần giao',
            requires: ORDERS_READ,
          },
          {
            keys: ['shipments:deliver'],
            label: 'Là shipper',
            hint: 'Có tên trong danh sách chọn shipper; xác nhận lấy hàng, giao xong, thu tiền',
          },
        ],
      },
      {
        title: 'Nhập, chuyển & điều chỉnh kho',
        items: [
          { keys: ['stock_movement:read'], label: 'Xem phiếu nhập / chuyển / điều chỉnh' },
          {
            keys: ['stock_movement:create', 'stock_movement:update', 'stock_movement:cancel'],
            label: 'Lập và xử lý phiếu kho',
            hint: 'Tạo, soạn, đóng gói, xuất và huỷ phiếu nhập / chuyển / điều chỉnh',
            requires: STOCK_READ,
          },
          { keys: ['stock_movement:receive'], label: 'Nhận hàng vào kho', requires: STOCK_READ },
          {
            keys: ['stock_movement:approve'],
            label: 'Duyệt điều chỉnh tồn kho (kiểm kê)',
            requires: STOCK_READ,
            level: 'manager',
          },
          {
            keys: ['inventory:create', 'inventory:update', 'inventory:delete'],
            label: 'Thiết lập tồn kho',
            hint: 'Thêm / bỏ sản phẩm khỏi kho, đặt mức tồn tối thiểu',
          },
          {
            keys: ['inventory:manage_damaged'],
            label: 'Xử lý hàng hỏng',
            hint: 'Đánh dấu hàng hỏng, xác nhận sửa xong, huỷ / thanh lý hàng hỏng tại nơi mình làm việc',
          },
        ],
      },
      {
        title: 'Từng chiếc & sơ đồ kho',
        items: [
          { keys: ['stock_units:read'], label: 'Xem từng chiếc (serial)', hint: 'Tra serial, xem đường đi và lịch sử từng chiếc' },
          {
            keys: ['stock_units:manage'],
            label: 'Bật / tắt theo dõi từng chiếc',
            hint: 'Sinh serial cho tồn hiện có của một sản phẩm',
            requires: ['stock_units:read'],
            level: 'manager',
          },
          {
            keys: ['stock_units:move'],
            label: 'Cất hàng và đổi ô',
            hint: 'Đặt chiếc vào ô trong kho, chuyển chiếc sang ô khác',
            requires: ['stock_units:read'],
          },
          { keys: ['warehouse_layout:read'], label: 'Xem sơ đồ kho', hint: 'Mặt bằng 2D, 3D và nội dung từng ô' },
          {
            keys: ['warehouse_layout:update'],
            label: 'Sửa sơ đồ kho',
            hint: 'Vẽ mặt bằng, thêm kệ / khu, sửa mẫu kệ và hàng đặt trong ô',
            requires: ['warehouse_layout:read'],
            level: 'manager',
          },
        ],
      },
    ],
  },
  {
    id: 'catalog',
    title: 'Hàng hoá & nhà cung cấp',
    summary: 'Sản phẩm, giá, danh mục, thương hiệu và nhà cung cấp / xưởng.',
    icon: Package,
    blocks: [
      {
        title: 'Hàng hoá',
        items: [
          {
            keys: ['products:create', 'products:update', 'products:delete'],
            label: 'Quản lý sản phẩm, giá',
            level: 'manager',
          },
          {
            keys: [
              'categories:create',
              'categories:update',
              'categories:delete',
              'brands:create',
              'brands:update',
              'brands:delete',
            ],
            label: 'Quản lý danh mục và thương hiệu',
            level: 'manager',
          },
        ],
      },
      {
        title: 'Nhà cung cấp / xưởng',
        items: [
          { keys: ['suppliers:read'], label: 'Xem nhà cung cấp / xưởng' },
          {
            keys: ['suppliers:create', 'suppliers:update', 'suppliers:delete'],
            label: 'Quản lý nhà cung cấp / xưởng',
            requires: SUPPLIERS_READ,
            level: 'manager',
          },
        ],
      },
    ],
  },
  {
    id: 'workshop',
    title: 'Xưởng sản xuất',
    summary: 'Đặt xưởng làm hàng còn thiếu, nhận hàng xưởng giao. Nhân viên xưởng tự có quyền khi được gắn xưởng.',
    icon: Factory,
    blocks: [
      {
        title: 'Phía cửa hàng / kho',
        items: [
          { keys: ['production_requests:read'], label: 'Xem yêu cầu sản xuất và danh sách cần sản xuất' },
          {
            keys: ['production_requests:create', 'production_requests:update', 'production_requests:delete'],
            label: 'Quản lý yêu cầu sản xuất',
            hint: 'Tạo, gửi xưởng, chuyển trạng thái, xoá bản nháp',
            requires: PRODUCTION_READ,
          },
          {
            keys: ['production:receive'],
            label: 'Nhận hàng xưởng giao',
            hint: 'Bước làm tăng tồn kho và công nợ xưởng',
            requires: PRODUCTION_READ,
          },
        ],
      },
    ],
  },
  {
    id: 'hr',
    title: 'Nhân sự',
    summary: 'Hồ sơ nhân viên, tài khoản đăng nhập, lịch làm và ngày lễ.',
    icon: Users,
    blocks: [
      {
        title: 'Nhân viên',
        items: [
          { keys: ['users:read'], label: 'Xem danh sách nhân viên', level: 'manager' },
          {
            keys: ['users:create', 'users:update'],
            label: 'Thêm và sửa nhân viên, cấp / khoá tài khoản',
            requires: ['users:read'],
            level: 'manager',
          },
          {
            keys: ['users:delete'],
            label: 'Xoá nhân viên',
            hint: 'Xoá là ẩn danh hoá hồ sơ - không lấy lại được',
            requires: ['users:read'],
            level: 'manager',
          },
        ],
      },
      {
        title: 'Lịch làm & ngày lễ',
        items: [
          {
            // Lịch của chính mình là mặc định (`read_own`), không có ô.
            keys: ['schedules:readBR', 'schedules:readWH'],
            label: 'Xem lịch làm của mọi người ở chi nhánh / kho mình',
          },
          {
            keys: ['schedules:read_all'],
            label: 'Xem lịch làm của mọi người, mọi nơi',
            hint: 'Dành cho tài khoản không gắn chi nhánh / kho nào',
            level: 'manager',
          },
          {
            keys: ['schedules:create', 'schedules:update', 'schedules:delete'],
            label: 'Xếp lịch làm',
            // Xếp ca cho người khác thì phải thấy lịch của họ.
            requires: ['schedules:readBR', 'schedules:readWH'],
            level: 'manager',
          },
          {
            keys: ['holidays:create', 'holidays:update', 'holidays:delete'],
            label: 'Quản lý ngày lễ',
            level: 'manager',
          },
        ],
      },
    ],
  },
  {
    id: 'store',
    title: 'Cửa hàng',
    summary: 'Chi nhánh, kho và gói dịch vụ của cửa hàng.',
    icon: Store,
    blocks: [
      {
        title: 'Chi nhánh & kho',
        items: [
          { keys: ['branches:read', 'warehouses:read'], label: 'Xem mọi chi nhánh và kho', level: 'manager' },
          {
            keys: [
              'branches:create',
              'branches:update',
              'branches:delete',
              'branches:assign_manager',
              'warehouses:create',
              'warehouses:update',
              'warehouses:delete',
              'warehouses:assign_manager',
            ],
            label: 'Quản lý chi nhánh và kho',
            hint: 'Mở, sửa, đóng, chỉ định người quản lý',
            requires: ['branches:read', 'warehouses:read'],
            level: 'manager',
          },
        ],
      },
      {
        title: 'Gói dịch vụ',
        items: [
          { keys: ['subscriptions:read'], label: 'Xem gói dịch vụ đang dùng', level: 'manager' },
          {
            keys: ['subscriptions:manage'],
            label: 'Nâng cấp / gia hạn gói (trả tiền)',
            requires: ['subscriptions:read'],
            level: 'manager',
          },
        ],
      },
    ],
  },
]
