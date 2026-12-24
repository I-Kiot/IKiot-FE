import { AxiosError } from "axios";

/** Mã lỗi backend → câu tiếng Việt; phải khớp `IKiot-BE/src/common/errors/error-codes.ts`. */
export const ERROR_MESSAGES = {
  ACCOUNT_HAS_NO_BRANCH: "Tài khoản chưa được phân về chi nhánh nào",
  ACCOUNT_HAS_NO_LOCATION: "Tài khoản chưa được phân về chi nhánh hoặc kho nào",
  ACCOUNT_HAS_NO_TENANT: "Tài khoản không thuộc cửa hàng nào",
  ACCOUNT_EMAIL_MISSING: "Tài khoản chưa có email nên chưa thể gửi mã xác minh. Vui lòng nhờ quản lý cập nhật email cho tài khoản",
  ACCOUNT_INACTIVE: "Tài khoản đã bị khóa hoặc chưa kích hoạt",
  ACCOUNT_NOT_FOUND_OR_LOCKED: "Tài khoản không tồn tại hoặc đã bị khóa",
  ACCOUNT_NOT_REGISTERED: "Email này chưa được đăng ký trong hệ thống",
  ADMIN_ONLY: "Chỉ quản trị viên hệ thống mới thực hiện được thao tác này",
  AI_CONVERSATION_NOT_FOUND: "Không tìm thấy cuộc hội thoại",
  AI_NOT_CONFIGURED: "Trợ lý AI chưa được cấu hình trên máy chủ",
  BARCODE_DUPLICATE_IN_REQUEST: "Mã vạch bị trùng trong cùng một yêu cầu",
  BARCODE_TAKEN: "Mã vạch đã tồn tại trong cửa hàng",
  BAD_REQUEST: "Yêu cầu không hợp lệ",
  BRANCH_ID_REQUIRED: "Cần chỉ rõ branchId",
  BRANCH_NOT_FOUND: "Không tìm thấy chi nhánh đang hoạt động",
  BRANCH_NOT_IN_TENANT: "Chi nhánh không thuộc cửa hàng của bạn",
  BRAND_IN_USE: "Không thể xoá thương hiệu vì vẫn còn sản phẩm sử dụng",
  BRAND_NOT_FOUND: "Không tìm thấy thương hiệu",
  CASH_DRAWER_ALREADY_OPEN: "Chi nhánh này đã có ca quầy cho hôm nay hoặc đang có ca chưa đóng",
  CASH_DRAWER_BRANCH_DENIED: "Bạn không thao tác được với quầy của chi nhánh khác",
  CASH_DRAWER_CLOSED: "Ca quầy đã đóng",
  CASH_DRAWER_CLOSED_TODAY: "Chi nhánh đã chốt két hôm nay. Mỗi chi nhánh chỉ mở một két mỗi ngày",
  CASH_DRAWER_CONFLICT: "Ca quầy vừa thay đổi, vui lòng tải lại và thử lại",
  CASH_DRAWER_END_LOG_REQUIRED: "Nhân viên đang giữ quầy phải ghi phiếu kết ca cuối cùng trước khi chốt",
  CASH_DRAWER_INSUFFICIENT: "Két không đủ tiền mặt cho khoản chi này. Nạp thêm tiền vào két rồi thử lại",
  CASH_DRAWER_LOCATION_INVALID: "Chỉ chi nhánh mới có két tiền. Chọn két của chi nhánh hoặc quỹ chủ shop",
  CASH_DRAWER_NONE_OPEN: "Chi nhánh chưa mở két. Mở két trước khi chi tiền mặt",
  CASH_DRAWER_NOT_FOUND: "Không tìm thấy ca quầy",
  CASH_DRAWER_NOT_HOLDER: "Chỉ nhân viên đang giữ quầy mới ghi được phiếu ca",
  CASH_DRAWER_NOT_CLOSED: "Két chưa chốt nên không mở lại được",
  CASH_DRAWER_REOPEN_NOT_TODAY: "Chỉ mở lại được két đã chốt trong hôm nay",
  CASH_DRAWER_WITHDRAW_EXCEEDS_COUNT: "Số tiền rút về không được lớn hơn số tiền đếm được trong két",
  CASH_FLOW_NOT_FOUND: "Không tìm thấy giao dịch",
  CATEGORY_HAS_CHILDREN: "Không thể xoá danh mục vì vẫn còn danh mục con",
  CATEGORY_IN_USE: "Không thể xoá danh mục vì vẫn còn sản phẩm sử dụng",
  CATEGORY_NAME_TAKEN: "Đã có danh mục cùng tên trong cùng nhóm cha",
  CATEGORY_NOT_FOUND: "Không tìm thấy danh mục",
  CATEGORY_PARENT_CYCLE: "Không thể đặt danh mục con làm danh mục cha",
  CATEGORY_PARENT_NOT_FOUND: "Danh mục cha không tồn tại",
  CATEGORY_PARENT_SELF: "Danh mục không thể là cha của chính nó",
  CURRENT_PASSWORD_INCORRECT: "Mật khẩu hiện tại không đúng",
  CUSTOMER_CODE_TAKEN: "Mã khách hàng đã tồn tại",
  CUSTOMER_CREDIT_LIMIT_EXCEEDED: "Khách đã vượt hạn mức công nợ",
  CUSTOMER_DEBT_ORDER_NOT_OWED: "Đơn này không còn nợ hoặc không phải đơn công nợ",
  CUSTOMER_DEBT_PAYMENT_EXCEEDS_DEBT: "Số tiền thu vượt quá số khách đang nợ",
  CUSTOMER_HAS_DEBT: "Khách còn công nợ nên chưa xoá được",
  CUSTOMER_NOT_FOUND: "Không tìm thấy khách hàng",
  CUSTOMER_PHONE_TAKEN: "Số điện thoại này đã thuộc về một khách hàng khác",
  DATE_RANGE_INVALID: "fromDate phải trước hoặc bằng toDate",
  EMAIL_ALREADY_IN_USE: "Email đã được sử dụng",
  EMAIL_NOT_CONFIGURED: "Dịch vụ gửi email chưa được cấu hình trên máy chủ",
  FOREIGN_KEY_VIOLATION: "Dữ liệu liên kết không tồn tại hoặc đang được sử dụng",
  GOOGLE_CALENDAR_NOT_CONFIGURED: "Chưa cấu hình GOOGLE_CALENDAR_API_KEY trên máy chủ",
  GOOGLE_CALENDAR_SYNC_FAILED: "Đồng bộ Google Calendar thất bại",
  GOOGLE_EMAIL_MISSING: "Tài khoản Google không có địa chỉ email",
  GOOGLE_EMAIL_UNVERIFIED: "Email Google chưa được xác thực",
  GOOGLE_SIGNIN_NOT_CONFIGURED: "Đăng nhập Google chưa được cấu hình trên máy chủ",
  GOOGLE_TOKEN_INVALID: "Phiên đăng nhập Google không hợp lệ hoặc đã hết hạn",
  HOLIDAY_DATE_INVALID: "Ngày lễ không hợp lệ (định dạng YYYY-MM-DD và phải là ngày có thật)",
  HOLIDAY_DUPLICATE: "Ngày lễ này đã tồn tại",
  HOLIDAY_NOT_FOUND: "Không tìm thấy ngày lễ",
  HOLIDAY_UPDATE_EMPTY: "Phải cung cấp date hoặc name",
  IDENTIFICATION_ALREADY_IN_USE: "Số căn cước đã tồn tại",
  IDENTIFICATION_DOB_INVALID: "Ngày sinh của nhân viên không hợp lệ",
  IDENTIFICATION_GENDER_MISMATCH: "Giới tính trên số căn cước không khớp với giới tính của nhân viên",
  IDENTIFICATION_LENGTH_INVALID: "Số căn cước phải gồm đúng 12 chữ số",
  IDENTIFICATION_NOT_NUMERIC: "Số căn cước chỉ được chứa chữ số",
  IDENTIFICATION_PROVINCE_INVALID: "Mã nơi đăng ký khai sinh trên số căn cước không hợp lệ",
  IDENTIFICATION_REQUIRED: "Số căn cước là bắt buộc",
  IDENTIFICATION_YEAR_MISMATCH: "Năm sinh trên số căn cước không khớp với ngày sinh của nhân viên",
  IMPORT_PRICE_ABOVE_RETAIL: "Đơn giá nhập không được lớn hơn giá bán lẻ",
  IMPORT_PRICE_MUST_BE_POSITIVE: "Đơn giá nhập phải lớn hơn 0",
  INSUFFICIENT_STOCK: "Hàng trên kệ không đủ", // tồn kho bán được = hàng trên kệ (stock − đã khoá)
  INTERNAL_ERROR: "Đã có lỗi xảy ra, vui lòng thử lại sau",
  INVALID_CREDENTIALS: "Số điện thoại hoặc mật khẩu không đúng",
  INVENTORY_ALREADY_AT_LOCATION: "Mặt hàng đã có tại địa điểm này",
  INVENTORY_NOT_FOUND: "Không tìm thấy dòng tồn kho",
  INVENTORY_STILL_HAS_STOCK: "Không thể gỡ mặt hàng khỏi địa điểm khi vẫn còn hàng (kể cả hàng hỏng). Hãy chuyển, bán, sửa hoặc huỷ hết trước.",
  INVOICE_NOT_FOUND: "Không tìm thấy hoá đơn",
  LOCATION_ALREADY_DELETED: "Địa điểm đã bị xoá",
  LOCATION_NAME_TAKEN: "Đã có địa điểm cùng loại dùng tên này",
  LOCATION_NOT_FOUND: "Không tìm thấy địa điểm",
  LOCATION_REQUIRED: "Điều chỉnh tồn kho phải chỉ rõ chi nhánh hoặc kho",
  LOCATION_STAFF_NOT_ELIGIBLE: "Nhân viên không đủ điều kiện làm quản lý địa điểm này",
  LOCATION_STAFF_POSTED_ELSEWHERE: "Nhân viên đang làm việc tại địa điểm khác",
  LOCATION_HAS_DEPENDENTS: "Không thể xoá địa điểm vì vẫn còn dữ liệu liên quan",
  LOCATION_STAFF_STILL_ATTACHED: "Không thể xoá địa điểm khi vẫn còn nhân viên trực thuộc",
  LOGIN_MOBILE_STAFF_ONLY: "Ứng dụng chỉ dành cho nhân viên và quản lý",
  LOGIN_WEB_CUSTOMER_DENIED: "Tài khoản khách hàng không đăng nhập được vào trang quản trị",
  NOTIFICATION_NOT_FOUND: "Không tìm thấy thông báo",
  ORDER_BRANCH_DENIED: "Bạn chỉ tạo được đơn hàng cho chi nhánh của mình",
  ORDER_CUSTOMER_PAY_TOO_LOW: "Số tiền khách đưa nhỏ hơn số phải trả",
  ORDER_CREDIT_CUSTOMER_REQUIRED: "Đơn tính công nợ cần chọn khách có tên, không dùng khách vãng lai",
  ORDER_CREDIT_DENIED: "Bạn không có quyền bán chịu (tính công nợ)",
  ORDER_PAYMENT_TERMS_LOCKED: "Đơn đã giao nên không đổi được hình thức thanh toán",
  ORDER_DISCOUNT_CONFLICT: "Không thể vừa giảm giá cả đơn vừa áp dụng khuyến mãi trên cùng một đơn hàng",
  ORDER_DISCOUNT_VALUE_REQUIRED: "Giảm giá cả đơn cần discountValue lớn hơn 0",
  ORDER_LINE_DISCOUNT_EXCEEDS_TOTAL: "Giảm giá vượt quá giá trị dòng hàng",
  ORDER_NOT_FOUND: "Không tìm thấy đơn hàng",
  ORDER_NOT_PENDING_SEPAY: "Đơn không còn chờ thanh toán QR",
  ORDER_PAYMENT_CONFLICT: "Đơn hàng vừa được thanh toán hoặc đã bị hủy, vui lòng tải lại",
  ORDER_PROMOTION_ALLOCATION_MISMATCH: "Không khớp được giảm giá với dòng hàng trong đơn",
  ORDER_STATUS_CONFLICT: "Trạng thái đơn hàng vừa thay đổi, vui lòng tải lại",
  ORDER_STATUS_TRANSITION_INVALID: "Không thể chuyển đơn hàng sang trạng thái này",
  ORDER_TRANSFER_AMOUNT_SHORT: "Số tiền chuyển khoản nhỏ hơn số phải trả",
  OTP_EXPIRED: "Mã OTP đã hết hạn hoặc chưa được yêu cầu. Vui lòng lấy mã mới.",
  OTP_CHALLENGE_INVALID: "Phiên xác minh không còn hợp lệ. Vui lòng đăng nhập hoặc thử lại từ đầu",
  OTP_INVALID: "Mã OTP không đúng",
  OTP_RESEND_TOO_SOON: "Bạn vừa yêu cầu mã, vui lòng đợi một lúc rồi gửi lại",
  OTP_TOO_MANY_ATTEMPTS: "Bạn đã nhập sai quá nhiều lần. Vui lòng yêu cầu mã mới",
  TOO_MANY_REQUESTS: "Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút",
  OTP_SEND_FAILED: "Không gửi được mã OTP qua email. Vui lòng thử lại sau ít phút.",
  PASSWORD_CONFIRMATION_MISMATCH: "Mật khẩu nhập lại không khớp",
  PASSWORD_NOT_SET: "Tài khoản này chưa đặt mật khẩu",
  PERMISSION_DENIED: "Bạn không có quyền thực hiện thao tác này",
  PHONE_ALREADY_REGISTERED: "Số điện thoại đã được đăng ký",
  PHONE_LENGTH_INVALID: "Số điện thoại phải gồm đúng 10 chữ số",
  PHONE_NOT_REGISTERED: "Số điện thoại hoặc email chưa được đăng ký trong hệ thống hoặc tài khoản đã bị khóa.",
  PHONE_PREFIX_INVALID: "Đầu số điện thoại di động Việt Nam không hợp lệ",
  PHONE_REQUIRED: "Số điện thoại là bắt buộc",
  PHONE_RESERVED_RANGE: "Số điện thoại này không dùng làm số nhân viên được",
  PLAN_IS_FREE: "Gói miễn phí dùng luồng dùng thử, không mua qua đây",
  PLAN_NOT_FOUND: "Không tìm thấy gói dịch vụ hoặc gói đã ngừng bán",
  PLAN_QUOTA_EXCEEDED: "Đã đạt giới hạn của gói dịch vụ. Vui lòng nâng cấp gói.",
  PLAN_UPDATE_EMPTY: "Không có trường nào để cập nhật",
  PRODUCT_CODE_DUPLICATE_IN_REQUEST: "Mã hàng bị trùng trong cùng một yêu cầu",
  PRODUCT_CODE_TAKEN: "Mã hàng đã tồn tại trong cửa hàng",
  PRODUCT_DISCONTINUED: "Sản phẩm đã ngừng kinh doanh",
  PRODUCT_HAS_STOCK: "Không thể ngừng kinh doanh: sản phẩm vẫn còn tồn kho.",
  PRODUCT_IN_STOCK_MOVEMENT: "Không thể ngừng kinh doanh: sản phẩm đang nằm trong phiếu chuyển kho chưa hoàn tất.",
  PRODUCT_IN_UNPAID_ORDER: "Không thể ngừng kinh doanh: sản phẩm đang nằm trong đơn hàng chưa thanh toán.",
  PRODUCT_ITEM_AT_LOCATION: "Không thể xoá mặt hàng khi nó vẫn được gán cho một hoặc nhiều địa điểm. Hãy gỡ khỏi tất cả địa điểm trước.",
  PRODUCT_ITEM_HAS_TRANSACTIONS: "Không thể xoá mặt hàng vì đã phát sinh đơn hàng hoặc phiếu chuyển kho. Hãy ngừng kinh doanh sản phẩm thay vì xoá.",
  PRODUCT_ITEM_IN_PROMOTION: "Không thể xoá mặt hàng vì đang nằm trong một chương trình khuyến mãi.",
  PRODUCT_ITEM_NOT_FOUND: "Không tìm thấy mặt hàng",
  PRODUCT_NOT_FOUND: "Không tìm thấy sản phẩm",
  PROMOTION_BRANCH_DENIED: "Khuyến mãi này không áp dụng cho chi nhánh của bạn",
  PROMOTION_CUSTOMER_REQUIRED:
    "Khuyến mãi này giới hạn lượt theo từng khách - không áp dụng cho khách vãng lai, hãy chọn hoặc tạo khách hàng",
  PROMOTION_CUSTOMER_USAGE_EXHAUSTED: "Khách hàng đã hết lượt sử dụng khuyến mãi này",
  PROMOTION_MAX_DISCOUNT_INVALID: "maxDiscountAmount chỉ dùng được khi giảm theo phần trăm",
  PROMOTION_NOT_APPLICABLE: "Một khuyến mãi đã chọn không còn tồn tại hoặc không áp dụng cho đơn này",
  PROMOTION_NOT_ELIGIBLE: "Khuyến mãi không đủ điều kiện áp dụng cho đơn này",
  PROMOTION_NOT_FOUND: "Không tìm thấy khuyến mãi",
  PROMOTION_NOT_STACKABLE: "Chỉ có thể chọn thêm khuyến mãi được phép cộng dồn (stackable)",
  PROMOTION_ORDER_ID_REQUIRED: "Cần orderId để áp dụng khuyến mãi",
  PROMOTION_STACK_LIMIT: "Vượt quá số khuyến mãi được cộng dồn",
  PROMOTION_USAGE_EXHAUSTED: "Khuyến mãi đã hết lượt sử dụng",
  QUANTITY_MUST_BE_POSITIVE: "Số lượng phải lớn hơn 0",
  RECORD_NOT_FOUND: "Không tìm thấy bản ghi cần thao tác",
  REFRESH_TOKEN_INVALID: "Refresh token không hợp lệ",
  RELATION_VIOLATION: "Thao tác này vi phạm ràng buộc giữa các bảng",
  REPORT_RANGE_TOO_LONG: "Khoảng thời gian báo cáo vượt quá giới hạn cho phép",
  REQUIRED_FIELD_MISSING: "Thiếu trường bắt buộc",
  RESET_TOKEN_INVALID: "Mã xác thực đặt lại mật khẩu không hợp lệ hoặc đã hết hạn",
  RESET_TOKEN_USED: "Mã đặt lại mật khẩu đã được sử dụng. Vui lòng yêu cầu mã mới",
  RESET_TOKEN_WRONG_TYPE: "Mã xác thực không dùng được để đặt lại mật khẩu. Vui lòng yêu cầu mã mới",
  ROLE_BEYOND_GRANT: "Không thể gán vai trò có quyền vượt quá quyền của bạn",
  ROLE_IN_USE: "Không thể xoá vai trò đang được gán cho nhân viên. Hãy chuyển họ sang vai trò khác trước.",
  ROLE_NAME_TAKEN: "Tên vai trò đã tồn tại",
  ROLE_NOT_FOUND: "Không tìm thấy vai trò",
  ROLE_NOT_IN_TENANT: "Vai trò không thuộc cửa hàng của bạn",
  SCHEDULE_COMPLETED_CANNOT_DELETE: "Không thể xóa lịch làm việc đã hoàn thành",
  SCHEDULE_LOCATION_REQUIRED: "Thiếu thông tin chi nhánh hoặc kho",
  SCHEDULE_NOT_EDITABLE: "Không tìm thấy lịch làm việc có thể sửa",
  SCHEDULE_NOT_FOUND: "Không tìm thấy lịch làm việc",
  SCHEDULE_OVERLAP: "Nhân viên bị trùng ca làm việc",
  SCHEDULE_SERIES_EMPTY: "Không có ngày nào trong khoảng đã chọn rơi vào các thứ đã chọn",
  SCHEDULE_SERIES_NOT_FOUND: "Không tìm thấy lịch lặp lại",
  SCHEDULE_SERIES_RANGE_INVALID: "Khoảng ngày không hợp lệ (ngày kết thúc phải sau ngày bắt đầu, tối đa 366 ngày)",
  SCHEDULE_ALREADY_ASSIGNED: "Nhân viên đã được phân vào ca này",
  SCHEDULE_STAFF_INVALID: "Một hoặc nhiều nhân viên không hợp lệ",
  SCHEDULE_USER_NOT_ASSIGNED: "Nhân viên không thuộc lịch làm việc này",
  SCOPE_FILTER_DENIED: "Bạn chỉ xem được dữ liệu thuộc phạm vi của mình",
  SEPAY_API_FAILED: "Không đọc được danh sách tài khoản từ SePay. Vui lòng thử lại sau.",
  SEPAY_API_NOT_CONFIGURED: "Máy chủ chưa cấu hình API token SePay (SEPAY_API_KEY)",
  SESSION_EXPIRED: "Phiên đăng nhập đã hết hạn hoặc bị thu hồi, vui lòng đăng nhập lại",
  SHIFT_LOG_HANDOVER_INVALID: "Ca hiện tại đã bắt đầu, hoặc bạn không được bàn giao ca này",
  SHIFT_LOG_NEXT_STAFF_INVALID: "nextStaffId chỉ dùng được với phiếu kết ca (END)",
  SHIFT_LOG_NEXT_STAFF_SELF: "Người nhận ca phải là người khác",
  SHIFT_LOG_START_REQUIRED: "Cần ghi phiếu bắt đầu ca (START) trước",
  SHIFT_TEMPLATE_INVALID: "Một hoặc nhiều ca mẫu không hợp lệ",
  SHIFT_TEMPLATE_NOT_FOUND: "Không tìm thấy ca mẫu",
  SKU_DUPLICATE_IN_REQUEST: "Mặt hàng này đã có trong yêu cầu, không thêm hai lần được",
  SKU_TAKEN: "Mã SKU này đã được dùng cho mặt hàng khác trong cửa hàng",
  SMS_NOT_CONFIGURED: "Dịch vụ SMS chưa được cấu hình",
  STAFF_ACCOUNT_ALREADY_DEACTIVATED: "Tài khoản nhân viên đã bị vô hiệu hóa",
  STAFF_ACCOUNT_EXISTS: "Nhân viên đã có tài khoản đăng nhập",
  STAFF_ACCOUNT_NOT_ACTIVATED: "Tài khoản nhân viên chưa được kích hoạt",
  STAFF_ACCOUNT_ONLY: "Chỉ tài khoản nhân viên mới thao tác được qua endpoint này",
  STAFF_IS_LOCATION_MANAGER: "Nhân viên này đang là quản lý của một chi nhánh hoặc kho. Hãy bổ nhiệm người khác trước.",
  STAFF_NOT_AT_BRANCH: "Không tìm thấy nhân viên đang hoạt động tại chi nhánh này",
  STAFF_NOT_FOUND: "Không tìm thấy nhân viên",
  STAFF_SELF_EDIT_DENIED: "Không thể tự sửa hồ sơ của mình ở đây - dùng /auth/me",
  STAFF_SINGLE_LOCATION_REQUIRED: "Nhân viên chỉ được trực thuộc một chi nhánh hoặc một kho",
  STAFF_WORKPLACE_REQUIRED: "Nhân viên phải thuộc một chi nhánh hoặc một kho",
  STATS_LOCATION_DENIED: "Bạn chỉ xem được báo cáo của địa điểm mình",
  STOCK_MOVEMENT_ADJUST_HAS_DESTINATION: "Phiếu kiểm kê không có địa điểm nhận",
  STOCK_MOVEMENT_ADJUST_NEGATIVE: "Điều chỉnh làm tồn kho xuống dưới 0",
  STOCK_MOVEMENT_ADJUST_STALE: "Tồn kho đã thay đổi kể từ lúc lập phiếu. Hãy sửa phiếu để cập nhật số hệ thống rồi đếm lại.",
  STOCK_MOVEMENT_ADJUST_LOCKED: "Không giảm được: một phần hàng đã đóng gói cho đơn nên không còn trên kệ. Hãy giảm ít hơn hoặc huỷ đơn đã đóng gói.",
  STOCK_MOVEMENT_CANCEL_DENIED: "Bạn không có quyền hủy phiếu này",
  STOCK_MOVEMENT_CANCEL_STATUS_INVALID: "Không thể hủy phiếu ở trạng thái hiện tại",
  STOCK_MOVEMENT_COUNTED_QTY_REQUIRED: "Thiếu số lượng thực đếm cho một hoặc nhiều mặt hàng",
  STOCK_MOVEMENT_DESTINATION_REQUIRED: "Phiếu nhập phải có địa điểm nhận",
  STOCK_MOVEMENT_DUPLICATE_ITEM: "Một mặt hàng chỉ được xuất hiện một lần trong phiếu",
  STOCK_MOVEMENT_EMPTY: "Không thể chốt phiếu chưa có mặt hàng",
  STOCK_MOVEMENT_LOCATION_DENIED: "Bạn chỉ thao tác được với phiếu tại nơi làm việc của mình",
  STOCK_MOVEMENT_NOT_ADJUST: "Chỉ phiếu kiểm kê mới duyệt theo cách này",
  STOCK_MOVEMENT_NOT_FOUND: "Không tìm thấy phiếu chuyển kho",
  STOCK_MOVEMENT_NO_ADJUSTMENT: "Không có chênh lệch nào: số thực đếm bằng số hệ thống cho mọi mặt hàng",
  STOCK_MOVEMENT_READ_DENIED: "Bạn không có quyền xem phiếu này",
  STOCK_MOVEMENT_RECEIVED_QTY_EXCEEDS: "Số thực nhận vượt quá số lượng trên phiếu",
  STOCK_MOVEMENT_RECEIVED_QTY_REQUIRED: "Thiếu số lượng thực nhận cho một hoặc nhiều mặt hàng",
  STOCK_MOVEMENT_RECEIVE_EMPTY: "Không thể nhận phiếu rỗng: phải có ít nhất một mặt hàng có số lượng thực nhận > 0",
  STOCK_MOVEMENT_SAME_LOCATION: "Địa điểm xuất và địa điểm nhận không được trùng nhau",
  STOCK_MOVEMENT_SHOULD_BE_RETURN: "Chuyển hàng từ chi nhánh về kho phải dùng loại phiếu RETURN thay vì EXPORT",
  STOCK_MOVEMENT_SOURCE_REQUIRED: "Phiếu phải có địa điểm xuất",
  STOCK_MOVEMENT_STATUS_INVALID: "Phiếu không ở trạng thái cho phép thao tác này",
  STOCK_MOVEMENT_SUPPLIER_REQUIRED: "Phiếu nhập phải có nhà cung cấp",
  STOCK_MOVEMENT_WRITE_DENIED: "Bạn không có quyền sửa phiếu này",
  SUBSCRIPTION_ALREADY_EXISTS: "Cửa hàng đã có gói dịch vụ",
  SUBSCRIPTION_CANCELLED: "Gói dịch vụ đã bị huỷ. Vui lòng đăng ký lại để tiếp tục sử dụng.",
  SUBSCRIPTION_EXPIRED: "Gói dịch vụ đã hết hạn. Vui lòng gia hạn để tiếp tục sử dụng.",
  SUBSCRIPTION_MISSING: "Cửa hàng chưa có gói dịch vụ nào",
  SUBSCRIPTION_NOT_FOUND: "Không tìm thấy gói dịch vụ đang hoạt động",
  SUPPLIER_CREDIT_LIMIT_EXCEEDED: "Vượt hạn mức công nợ của nhà cung cấp",
  SUPPLIER_HAS_DEBT: "Không thể xoá nhà cung cấp khi còn công nợ",
  SUPPLIER_HAS_TRANSACTIONS: "Không thể xoá nhà cung cấp đã phát sinh hàng hoá hoặc giao dịch. Bạn có thể ngừng sử dụng thay vì xoá.",
  SUPPLIER_NOT_FOUND: "Không tìm thấy nhà cung cấp",
  SUPPLIER_PAYMENT_EXCEEDS_DEBT: "Số tiền thanh toán vượt quá công nợ hiện tại",
  TENANT_BANKING_ACCOUNT_TAKEN: "Số tài khoản này đã được một cửa hàng khác dùng để nhận tiền",
  TENANT_BANKING_INCOMPLETE: "Cần điền đủ số tài khoản, ngân hàng và chủ tài khoản, hoặc để trống cả ba",
  TENANT_BANKING_HAS_PENDING_SEPAY: "Còn đơn đang chờ khách chuyển khoản vào tài khoản hiện tại. Hãy hoàn tất hoặc huỷ các đơn đó trước khi đổi tài khoản.",
  TENANT_BANKING_NOT_CONFIGURED: "Cửa hàng chưa cấu hình thông tin ngân hàng để nhận thanh toán SePay",
  TENANT_SEPAY_NOT_LINKED: "Tài khoản ngân hàng của cửa hàng chưa liên kết SePay nên chưa thể thu tiền bằng mã QR",
  TENANT_ID_REQUIRED: "Thao tác này cần chỉ rõ cửa hàng",
  TENANT_MISMATCH: "Không thể truy cập dữ liệu của cửa hàng khác",
  TENANT_NAME_TAKEN: "Tên cửa hàng đã được sử dụng",
  TENANT_NOT_FOUND: "Không tìm thấy cửa hàng",
  TENANT_OWNER_ONLY: "Chỉ chủ cửa hàng mới thực hiện được thao tác này",
  TICKET_ACCESS_DENIED: "Không có quyền với yêu cầu hỗ trợ này",
  TICKET_CLOSED: "Không thể trả lời yêu cầu đã đóng",
  TICKET_NOT_FOUND: "Không tìm thấy yêu cầu hỗ trợ",
  TRIAL_CANNOT_RENEW: "Gói dùng thử không gia hạn được. Vui lòng nâng cấp lên gói trả phí.",
  TRIAL_PLAN_UNAVAILABLE: "Gói dùng thử hiện không khả dụng",
  UNAUTHENTICATED: "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.",
  UNIQUE_VIOLATION: "Giá trị đã tồn tại",
  UPLOAD_FAILED: "Tải tệp lên thất bại",
  UPLOAD_FILE_REQUIRED: "Chưa chọn tệp để tải lên",
  UPLOAD_FILE_TOO_LARGE: "Tệp vượt quá giới hạn 5MB",
  UPLOAD_FORMAT_UNSUPPORTED: "Định dạng tệp không được hỗ trợ",
  UPLOAD_NOT_CONFIGURED: "Dịch vụ lưu trữ ảnh chưa được cấu hình trên máy chủ",
  USER_NOT_FOUND: "Không tìm thấy người dùng",
  VALIDATION_FAILED: "Dữ liệu gửi lên không hợp lệ",
  VALUE_TOO_LONG: "Giá trị vượt quá độ dài cho phép",
  WAREHOUSE_NOT_FOUND: "Không tìm thấy kho",
  WAREHOUSE_NOT_IN_TENANT: "Kho không thuộc cửa hàng của bạn",
  WEBHOOK_API_KEY_INVALID: "API key không hợp lệ",

  // Giữ hàng, lô hàng, kho hàng hỏng
  INSUFFICIENT_AVAILABLE_STOCK: "Không đủ hàng có thể bán (một phần đã được giữ cho đơn khác)",
  INVENTORY_LOT_SHORTAGE: "Số liệu lô hàng không khớp tồn kho, vui lòng báo quản trị",
  INVENTORY_CUSTOM_LOT_NOT_FOUND: "Không tìm thấy lô hàng làm riêng cho dòng đơn này tại kho",
  // Ba mã dưới không còn được BE ném (bỏ kho hàng hỏng riêng 2026-11-26), giữ vì mã chỉ thêm, không xoá.
  LOCATION_NOT_SELLABLE: "Không thể giữ hoặc bán hàng ở kho hàng hỏng",
  LOCATION_DAMAGED_INVALID: "Kho hàng hỏng phải là một kho hàng hỏng khác của cửa hàng",
  LOCATION_DAMAGED_REQUIRED: "Kho này chưa có kho hàng hỏng mặc định",
  INSUFFICIENT_DAMAGED_STOCK: "Không đủ hàng hỏng tại đây để sửa hoặc huỷ",
  INVENTORY_LOCATION_DENIED: "Bạn chỉ xử lý được hàng hỏng tại nơi mình làm việc",
  RESERVATION_NOT_ACTIVE: "Dòng đơn chưa được giữ đủ hàng tại kho này",
  RESERVATION_NOT_FOUND: "Không tìm thấy phần hàng đã giữ",
  // Nhập hàng 2 luồng
  IMPORT_SOURCE_REQUIRED: "Cần chọn luồng nhập: từ nhà cung cấp hay từ xưởng",
  IMPORT_SOURCE_SUPPLIER_MISMATCH: "Loại nhà cung cấp không khớp với luồng nhập đã chọn",
  IMPORT_PRODUCTION_ITEM_REQUIRED: "Mỗi dòng nhập từ xưởng phải gắn với một dòng yêu cầu sản xuất",
  IMPORT_PRODUCTION_ITEM_MISMATCH: "Dòng yêu cầu sản xuất không khớp xưởng, sản phẩm hoặc đã đóng",
  IMPORT_PRODUCTION_QTY_EXCEEDS: "Số nhận vượt quá số còn lại của yêu cầu sản xuất",
  STOCK_MOVEMENT_DEFECT_QTY_EXCEEDS: "Số hàng lỗi không được vượt quá số thực nhận",
  // Đơn hàng
  ORDER_ASSIGNEE_REQUIRED: "Đơn đã xác nhận phải có người phụ trách",
  ORDER_ASSIGNEE_INVALID: "Người phụ trách không hợp lệ hoặc đã ngừng hoạt động",
  ORDER_ASSIGNEE_WRONG_LOCATION: "Người phụ trách phải làm việc tại nơi bán của đơn",
  ORDER_SELLER_INVALID: "Nhân viên bán hàng phải là chủ shop hoặc nhân viên đang làm tại nơi bán",
  ORDER_CANCEL_NOT_ALLOWED: "Đơn đã bàn giao, không huỷ được - hãy tạo đơn hoàn",
  ORDER_COMBO_INVALID: "Combo không hợp lệ",
  ORDER_EMPTY: "Đơn hàng chưa có sản phẩm",
  ORDER_ITEM_CUSTOM_LOCKED: "Thông số hàng làm riêng đã khoá vì đã gửi xưởng",
  ORDER_ITEM_NOT_CUSTOMIZABLE: "Sản phẩm này không nhận làm theo yêu cầu",
  ORDER_ITEM_NOT_MANUFACTURABLE:
    "Sản phẩm chưa bật \"Có thể sản xuất\" nên không làm riêng theo yêu cầu được",
  ORDER_ITEM_NOT_FOUND: "Không tìm thấy dòng đơn",
  ORDER_NOT_CONFIRMABLE: "Chỉ xác nhận được đơn nháp hoặc đơn chờ xác nhận",
  ORDER_NOT_DRAFT: "Chỉ sửa được đơn nháp",
  ORDER_SOURCE_LOCATION_INVALID: "Kho xuất không hợp lệ",
  ORDER_NOT_EDITABLE: "Đơn này không sửa được nữa (đã đóng gói thì không đổi hàng, đã giao đi thì không sửa)",
  ORDER_ITEM_IN_PRODUCTION: "Dòng hàng này đã nằm trong yêu cầu sản xuất - gỡ khỏi yêu cầu trước khi bỏ",
  ORDER_DEPOSIT_CHANGED: "Tiền cọc sau khi sửa sẽ khác số đã thu - hãy giữ nguyên số tiền cọc",
  ORDER_DEPOSIT_EXCEEDS_TOTAL: "Tiền cọc vượt quá tổng tiền đơn",
  ORDER_DELIVERY_INFO_REQUIRED: "Đơn giao tận nơi phải có tên người nhận, SĐT và địa chỉ giao hàng",
  ORDER_REFUND_AMOUNT_REQUIRED: "Đơn đã thu tiền - hãy nhập số tiền hoàn cho khách (0 nếu giữ lại)",
  ORDER_REFUND_EXCEEDS_DEPOSIT: "Số tiền hoàn vượt quá số tiền shop đang giữ",
  ORDER_REMITTANCE_AMOUNT_MISMATCH: "Số tiền nhận không khớp với số shipper đã thu",
  ORDER_REMITTANCE_NOT_PENDING: "Đơn này không có tiền mặt nào đang chờ shipper nộp lại",
  ORDER_SHIP_INSUFFICIENT_STOCK: "Không đủ hàng để chuyển đơn sang đang vận chuyển",
  // Yêu cầu sản xuất
  PRODUCTION_REQUEST_CUSTOM_LINE_REQUIRED: "Hàng làm riêng phải gắn với dòng đơn tương ứng",
  PRODUCTION_REQUEST_EMPTY: "Yêu cầu sản xuất chưa có dòng nào",
  PRODUCTION_REQUEST_ITEM_NOT_FOUND: "Không tìm thấy dòng yêu cầu sản xuất",
  PRODUCTION_REQUEST_LOCKED: "Yêu cầu đã gửi xưởng, không sửa được nữa",
  PRODUCTION_REQUEST_NOT_FOUND: "Không tìm thấy yêu cầu sản xuất",
  PRODUCTION_REQUEST_STATUS_INVALID: "Không chuyển được yêu cầu sản xuất sang trạng thái này",
  SUPPLIER_NOT_WORKSHOP: "Nhà cung cấp được chọn không phải xưởng",
  SUPPLIER_TYPE_LOCKED: "Không đổi được loại nhà cung cấp đã có phiếu nhập hoặc yêu cầu sản xuất",
  IMPORT_WORKSHOP_VIA_PRODUCTION_REQUEST: "Hàng của xưởng nhập qua yêu cầu sản xuất, không nhập bằng phiếu nhập thường",
  PRODUCTION_REQUEST_DUPLICATE_ITEM: "Mặt hàng này đã có trong yêu cầu sản xuất",
  PRODUCTION_EXCEEDS_ORDER_SHORTAGE: "Số lượng đặt xưởng nhiều hơn số đơn hàng còn thiếu (đã tính các yêu cầu sản xuất đang mở cho mặt hàng này). Xác nhận nếu vẫn muốn đặt dư.",
  PRODUCTION_REQUEST_ORDER_ITEM_INVALID: "Dòng đơn không hợp lệ: khác mặt hàng, không thuộc cửa hàng hoặc đã giao đi",
  PRODUCTION_REQUEST_LOCATION_DENIED: "Bạn chỉ thao tác được yêu cầu sản xuất giao về nơi mình làm việc",
  PRODUCTION_REQUEST_HAS_RECEIPTS: "Yêu cầu đã nhận hàng, không huỷ được",
  PRODUCTION_REQUEST_RECEIVE_EMPTY: "Phải nhận ít nhất một dòng với số lượng lớn hơn 0",
  PRODUCTION_REQUEST_CODE_UNAVAILABLE: "Không tạo được mã yêu cầu sản xuất, vui lòng thử lại",
  PRODUCTION_REQUEST_ITEM_NOT_PRODUCIBLE: "Chỉ đặt xưởng được sản phẩm thường (không phải combo hay dịch vụ)",
  PRODUCTION_REQUEST_LINE_FIXED_BY_ORDER: "Dòng này làm theo đơn hàng nên không đổi thuộc tính hay giá ở đây được. Hãy sửa ở dòng đơn hàng.",
  PRODUCT_ATTRIBUTE_DUPLICATE: "Hai thuộc tính của hàng hoá trùng tên",
  PRODUCT_ATTRIBUTE_NOT_FOUND: "Thuộc tính không thuộc hàng hoá này - tải lại trang rồi thử lại",
  PRODUCT_ATTRIBUTE_VALUE_REQUIRED: "Giá trị thuộc tính không được để trống",
  PRODUCT_EDIT_STALE: "Hàng hoá vừa được người khác sửa sau khi bạn mở - tải lại trang để xem bản mới rồi sửa lại",
  PRODUCT_ATTRIBUTE_IN_USE: "Phiên bản khác của hàng hoá vẫn đang dùng thuộc tính này - xoá giá trị ở các phiên bản đó trước",
  PRODUCT_COMBO_INVALID:
    "Thành phần combo không hợp lệ: cần ít nhất một món, không trùng món, không chứa chính nó (kể cả qua combo khác), không lồng quá 5 tầng và không dùng hàng đã ngừng kinh doanh",
  PRODUCT_ITEM_IN_COMBO: "Mặt hàng đang là thành phần của một combo còn bán - gỡ khỏi combo trước",
  // Nhập hàng hoá từ Excel; chi tiết từng dòng đọc qua `importErrorsOf`.
  PRODUCT_IMPORT_FILE_INVALID: "File không đúng mẫu nhập hàng hóa",
  PRODUCT_IMPORT_ROWS_INVALID: "File có dòng chưa hợp lệ - chưa có hàng hóa nào được tạo",
  PRODUCT_IMPORT_STOCK_DENIED: "Bạn không có quyền ghi tồn kho ở địa điểm trong file - để trống các cột Tồn kho hoặc nhờ quản lý nhập",
  ORDER_IMPORT_FILE_INVALID: "File không đúng mẫu nhập đơn hàng",
  ORDER_IMPORT_ROWS_INVALID: "File có dòng chưa hợp lệ - chưa có đơn nào được tạo",
  EXCEL_EXPORT_TOO_LARGE: "Quá nhiều dòng để xuất một lần - lọc hẹp lại hoặc chọn bớt rồi xuất",
  PRODUCT_COMBO_COMPONENT_DISCONTINUED:
    "Combo có món thuộc hàng hoá đã ngừng kinh doanh - bỏ món đó khỏi combo (hoặc kinh doanh lại hàng hoá) trước",
  PRODUCT_ITEM_NOT_STOCKABLE: "Combo và dịch vụ không có tồn kho riêng - hãy nhập / chuyển từng món của combo",
  PRODUCT_ITEM_TYPE_MISMATCH: "Phiên bản phải cùng loại với sản phẩm (hàng hoá / combo / dịch vụ)",
  PRODUCTION_REQUEST_ITEM_NOT_MANUFACTURABLE: "Mặt hàng này không sản xuất được, hãy tạo đơn nhập hàng từ nhà cung cấp",
  PRODUCTION_REQUEST_CLOSE_REASON_REQUIRED: "Đóng yêu cầu khi chưa nhận đủ phải ghi lý do",
  PRODUCTION_REQUEST_IN_PRODUCTION: "Xưởng đã xác nhận đang làm yêu cầu này, chỉ xưởng mới huỷ được",
  PRODUCTION_REQUEST_NOT_ACCEPTABLE: "Yêu cầu này không còn chờ xác nhận (đã có người nhận làm hoặc shop đã huỷ)",
  // Nhân viên xưởng & phiếu giao xưởng (2026-10-09)
  WORKSHOP_STAFF_NOT_LINKED: "Tài khoản chưa được gắn với xưởng nào",
  USER_WORKSHOP_INVALID: "Xưởng đã chọn không phải xưởng của cửa hàng",
  PRODUCTION_DELIVERY_NOT_FOUND: "Không tìm thấy phiếu giao",
  PRODUCTION_DELIVERY_STATUS_INVALID: "Phiếu giao không còn ở trạng thái chờ nhận, hoặc yêu cầu còn phiếu giao chờ nhận",
  PRODUCTION_DELIVERY_EMPTY: "Phiếu giao phải có ít nhất một mặt hàng",
  PRODUCTION_DELIVERY_QTY_EXCEEDS: "Số giao vượt số còn lại của yêu cầu (đã tính các phiếu đang chờ nhận)",
  PRODUCTION_DELIVERY_RECEIVE_EXCEEDS: "Số nhận vượt số xưởng ghi trên phiếu giao",
  PRODUCTION_DELIVERY_ITEM_MISMATCH: "Mặt hàng không có trên phiếu giao này",
  PRODUCTION_DELIVERY_CODE_UNAVAILABLE: "Không tạo được mã phiếu giao, vui lòng thử lại",
  // Đóng hàng & giao hàng
  FULFILLMENT_ALREADY_EXISTS: "Đơn này đã có phiếu đóng hàng",
  FULFILLMENT_LOCATION_DENIED: "Bạn không thao tác được ở kho này",
  FULFILLMENT_NOT_FOUND: "Không tìm thấy phiếu đóng hàng",
  FULFILLMENT_ORDER_NOT_READY: "Đơn chưa sẵn sàng để đóng hàng",
  FULFILLMENT_MULTIPLE_SOURCES: "Hàng của đơn nằm ở nhiều kho - chuyển kho về một nơi rồi đóng hàng",
  FULFILLMENT_LINE_NO_SOURCE: "Có dòng hàng chưa có kho xuất - bổ sung kho xuất trước khi đóng hàng",
  FULFILLMENT_NOTHING_TO_PACK: "Đơn không có mặt hàng nào cần đóng gói",
  FULFILLMENT_PACKAGES_INCOMPLETE: "Chưa đóng đủ số kiện",
  FULFILLMENT_QTY_EXCEEDS: "Số lượng vượt quá số trên đơn",
  FULFILLMENT_STATUS_INVALID: "Phiếu đóng hàng không ở trạng thái phù hợp",
  FULFILLMENT_VERIFY_DENIED: "Chỉ người phụ trách đơn mới xác nhận được hàng đã đóng",
  CARRIER_WEBHOOK_INVALID: "Dữ liệu từ hãng vận chuyển không hợp lệ",
  SHIPMENT_FULFILLMENT_NOT_HANDED_OVER: "Hàng chưa được bàn giao",
  SHIPMENT_NOT_ASSIGNED: "Bạn không phải người giao đơn này",
  SHIPMENT_NOT_FOUND: "Không tìm thấy lần giao hàng",
  SHIPMENT_PROOF_REQUIRED: "Cần ít nhất một ảnh bằng chứng giao hàng",
  SHIPMENT_STATUS_INVALID: "Lần giao không ở trạng thái phù hợp",
  SHIPMENT_TRACKING_TAKEN: "Mã vận đơn đã tồn tại",
  SHIPMENT_ALREADY_OPEN: "Đơn đã được giao cho shipper / đơn vị vận chuyển rồi",
  SHIPMENT_ORDER_NOT_PACKED: "Đơn chưa đóng gói nên chưa giao cho đơn vị vận chuyển được",
  SHIPMENT_DRIVER_REQUIRED: "Giao nội bộ cần chọn shipper",
  SHIPMENT_DRIVER_INVALID: "Shipper phải là chủ shop, người phụ trách đơn, hoặc nhân viên có quyền giao hàng",
  SHIPMENT_DRIVER_NOT_ALLOWED: "Đơn giao qua đơn vị vận chuyển ngoài không gán shipper của shop",
  INVENTORY_LOCK_MISMATCH: "Số hàng đã khoá cho đơn không khớp - liên hệ quản lý kho để kiểm tra",
  ORDER_NOT_STORE_PICKUP: "Chỉ đơn khách tới lấy mới thu tiền và giao hàng tại quầy",
  SHIPMENT_NOT_FOR_PICKUP: "Đơn khách tới lấy được giao tại quầy, không giao cho vận chuyển",
  ORDER_PICKUP_NO_SHIPPING_FEE: "Đơn khách tới lấy không có phí giao hàng",
  ORDER_PICKUP_BALANCE_DUE: "Còn tiền chưa thu - thu đủ rồi mới giao hàng cho khách",
  ORDER_PICKUP_NOT_READY: "Đơn chưa đóng gói xong hoặc đã được giao, nên chưa thao tác được",
  ORDER_FULFILLMENT_TYPE_LOCKED: "Đơn đã có lần giao, không đổi được giữa khách tới lấy và giao tận nơi",
  ORDER_PICKUP_ALREADY_COLLECTED: "Đơn đã thu tiền tại quầy, không đổi sang giao tận nơi được - hãy huỷ đơn rồi tạo lại",
  ORDER_STEP_DENIED: "Chỉ chủ shop, người phụ trách đơn, hoặc người có quyền tại kho này mới làm được bước này",
  SHIPMENT_DELIVER_INTERNAL_ONLY: "Đơn giao qua đơn vị vận chuyển ngoài sẽ được hãng cập nhật, không xác nhận tay được",
  SHIPMENT_ORDER_NOT_SHIPPING: "Đơn chưa ở trạng thái Đang vận chuyển",
  ORDER_USE_PAY_OFFLINE: "Không chuyển đơn sang Hoàn thành bằng tay - hãy dùng nút thu tiền (thanh toán tại quầy)",
  ORDER_EDIT_LOCKED_BY_PAYMENT: "Đơn đã thanh toán đủ nên không sửa hàng hay giá được nữa - muốn đổi thì hoàn tiền / tạo đơn hoàn",
  ORDER_TOTAL_BELOW_PAID: "Tổng tiền sau khi sửa thấp hơn số khách đã trả",
  STOCK_MOVEMENT_CONFLICT: "Phiếu vừa được người khác cập nhật, đã tải lại dữ liệu mới",
  ORDER_REFUND_EXCEEDS_PAID: "Số tiền hoàn vượt quá số shop đang giữ",
  ORDER_RETURN_REFUND_REQUIRED: "Đơn đang giữ tiền của khách - hãy nhập số tiền hoàn (nhập 0 nếu shop giữ lại)",
  ORDER_NO_HELD_MONEY: "Đơn này không còn tiền giữ treo cần quyết định - có thể vừa được xử lý, đã tải lại",
  ORDER_COLLECTION_AMOUNT_MISMATCH: "Số tiền thu phải đúng bằng số còn phải thu",
  SEPAY_TRANSACTION_NOT_FOUND: "Không tìm thấy giao dịch SePay này",
  SEPAY_TRANSACTION_ALREADY_RESOLVED: "Giao dịch này đã được xử lý trước đó - đã tải lại danh sách",
  SEPAY_TRANSACTION_NOT_REFUNDABLE: "Giao dịch này không có khoản thu chưa gắn đơn để hoàn - hãy chọn \"Đã đối chiếu với đơn\" hoặc \"Bỏ qua\"; phần khách trả dư của đơn đã chốt thì hoàn tại đơn đó",
  QR_PAYMENT_EXPIRED: "Mã QR đã hết hạn - tạo mã mới hoặc thu tiền mặt",
  ORDER_QR_PAYMENT_NOT_PENDING: "Khoản chuyển khoản QR không còn chờ - có thể khách vừa chuyển xong",
  // Hoàn hàng
  ORDER_RETURN_CONDITION_REQUIRED: "Cần chọn tình trạng cho từng dòng hàng hoàn",
  ORDER_RETURN_DENIED: "Chỉ người phụ trách đơn hoặc người có quyền mới tạo được đơn hoàn",
  ORDER_RETURN_EMPTY: "Đơn hoàn chưa có dòng nào",
  ORDER_RETURN_NOT_FOUND: "Không tìm thấy đơn hoàn",
  ORDER_RETURN_ORDER_NOT_RETURNABLE: "Hàng chưa rời cửa hàng - hãy huỷ đơn thay vì tạo đơn hoàn",
  ORDER_RETURN_QTY_EXCEEDS: "Số lượng hoàn vượt quá số đã bán",
  ORDER_RETURN_STATUS_INVALID: "Đơn hoàn không ở trạng thái phù hợp",
  // Kênh bán & thanh toán (Phase 2)
  CHANNEL_MAPPING_DUPLICATE: "Sản phẩm trên sàn này đã được liên kết với một mặt hàng",
  CHANNEL_MAPPING_NOT_FOUND: "Không tìm thấy liên kết sản phẩm",
  PAYMENT_AMOUNT_EXCEEDS_DUE: "Số tiền vượt quá số còn phải thu",
  PAYMENT_NOT_FOUND: "Không tìm thấy khoản thanh toán",
  PAYMENT_REFUND_EXCEEDS_PAID: "Số tiền hoàn vượt quá số đã thu",
  PAYMENT_STATUS_INVALID: "Khoản thanh toán không ở trạng thái phù hợp",
  SALES_CHANNEL_ALREADY_CONNECTED: "Shop này đã được kết nối",
  SALES_CHANNEL_AUTH_FAILED: "Kết nối với sàn thất bại",
  SALES_CHANNEL_NOT_CONFIGURED: "Kết nối sàn chưa được cấu hình trên máy chủ",
  SALES_CHANNEL_NOT_FOUND: "Không tìm thấy kênh bán",
  // Theo dõi từng chiếc (serial)
  STOCK_UNIT_NOT_FOUND: "Không tìm thấy chiếc hàng này",
  STOCK_UNIT_WRONG_ITEM: "Serial này thuộc sản phẩm khác, không đúng mặt hàng đang thao tác",
  STOCK_UNIT_NOT_AVAILABLE: "Chiếc này không còn sẵn sàng (đã bán, đang giao hoặc không ở nơi này)",
  STOCK_UNIT_DUPLICATE_IN_REQUEST: "Có serial bị trùng trong cùng một lần quét",
  STOCK_UNIT_COUNT_EXCEEDS: "Số serial quét vượt quá số lượng của dòng hàng",
  STOCK_UNIT_COUNT_MISMATCH: "Số serial quét phải bằng đúng số lượng của dòng hàng",
  STOCK_UNIT_SERIAL_TAKEN: "Serial này đã có trên một chiếc khác trong kho",
  STOCK_UNIT_SERIAL_INVALID: "Mã serial không hợp lệ: không được để trống và tối đa 64 ký tự",
  STOCK_UNIT_SERIAL_NOT_TRACKED: "Mặt hàng này chưa bật theo dõi từng chiếc (serial) nên không nhập serial của hãng được",
  STOCK_UNIT_SERIAL_NOT_EDITABLE: "Chỉ sửa được serial của hãng, và chỉ khi chiếc còn trong kho hoặc là hàng hoàn",
  STOCK_UNIT_STATE_CONFLICT: "Trạng thái chiếc hàng vừa thay đổi, vui lòng tải lại và thử lại",
  STOCK_UNIT_TRACKING_IN_USE: "Không tắt được theo dõi từng chiếc vì vẫn còn chiếc đang tồn, đang đóng gói hoặc đang vận chuyển",
  STOCK_UNIT_TRACKING_UNSUPPORTED: "Combo và dịch vụ không theo dõi được từng chiếc",
  STOCK_UNIT_OPENING_TOO_LARGE: "Tồn hiện tại quá nhiều để bật theo dõi từng chiếc một lần (tối đa 5000 chiếc)",
  // Sơ đồ kho
  STORAGE_NODE_NOT_FOUND: "Không tìm thấy vị trí trong sơ đồ kho",
  STORAGE_NODE_CODE_TAKEN: "Mã vị trí đã tồn tại trong sơ đồ này",
  STORAGE_NODE_NOT_EMPTY: "Không thể xóa hoặc dựng lại vì vị trí vẫn còn hàng. Hãy chuyển hết hàng ra trước.",
  STORAGE_NODE_NOT_HOLDING: "Vị trí này không thể nhận hàng. Hãy chọn một ô đang hoạt động.",
  STORAGE_NODE_WRONG_LOCATION: "Vị trí này thuộc kho hoặc chi nhánh khác",
  STORAGE_NODE_FULL: "Ô đã đầy, vượt quá sức chứa",
  STORAGE_NODE_OVERLAP: "Vị trí đè lên một kệ hoặc khu khác",
  STORAGE_NODE_OUTSIDE_FLOOR: "Vị trí nằm ra ngoài mặt sàn",
  STORAGE_NODE_TOO_TALL: "Kệ hoặc khu cao hơn chiều cao mặt bằng",
  STORAGE_NODE_TOO_BIG: "Kệ hoặc khu to hơn mặt bằng",
  STORAGE_NODE_SIZE_FROM_RACK: "Kích thước tầng, ô và kệ tính từ thông số kệ. Hãy dùng «Dựng lại kệ»",
  STORAGE_LAYOUT_TOO_SMALL: "Mặt bằng mới quá nhỏ, sẽ cắt mất kệ hoặc khu đang có",
  STORAGE_LAYOUT_STALE: "Sơ đồ vừa được người khác chỉnh sửa. Hãy tải lại rồi sắp xếp lại",
  STORAGE_LAYOUT_LOCATION_DENIED: "Bạn không có quyền thao tác sơ đồ của nơi này",
  RACK_TEMPLATE_NOT_FOUND: "Không tìm thấy mẫu kệ",
  RACK_TEMPLATE_INVALID: "Thông số mẫu kệ không hợp lệ",
  RACK_TEMPLATE_NAME_TAKEN: "Đã có mẫu kệ cùng tên",
} as const;

export type ApiErrorCode = keyof typeof ERROR_MESSAGES;

/** Các mã báo phiên không dùng được nữa. */
export const TOKEN_EXPIRED_CODES: ReadonlySet<string> = new Set<ApiErrorCode>([
  "SESSION_EXPIRED",
  "REFRESH_TOKEN_INVALID",
]);

/** Thân lỗi backend trả về, phần frontend thực sự đọc. */
interface ApiErrorBody {
  code?: string;
  message?: string;
  error?: string;
  /** Chi tiết đi kèm, hình dạng tuỳ mã lỗi - chỉ đọc qua type guard (vd. `shortStockLinesOf`). */
  errors?: unknown;
  /** `OTP_INVALID`: số lần nhập còn lại. */
  attemptsLeft?: number;
  /** `OTP_RESEND_TOO_SOON`: số giây phải đợi để gửi lại. */
  retryAfterSeconds?: number;
  /** `CASH_DRAWER_INSUFFICIENT`: két còn, cần, thiếu bao nhiêu. Đọc qua `drawerShortageOf`. */
  sessionId?: string;
  balance?: number;
  required?: number;
  shortfall?: number;
  /** `STORAGE_NODE_*` (sơ đồ kho): mã vị trí bị chặn và vị trí nó đè lên. */
  nodeCode?: string;
  conflictCode?: string;
  /** `STORAGE_NODE_TOO_TALL`: chiều cao vật và chiều cao mặt bằng (m). */
  height?: number;
  maxHeight?: number;
  /** `STORAGE_NODE_TOO_BIG`: kích thước vật và kích thước mặt bằng (m). */
  width?: number;
  depth?: number;
  maxWidth?: number;
  maxDepth?: number;
  /** `STORAGE_LAYOUT_TOO_SMALL`: các vị trí sẽ bị cắt. */
  nodeCodes?: string[];
}

/** Lấy thân lỗi ra khỏi một lỗi axios bất kỳ. */
export function getApiErrorBody(error: unknown): ApiErrorBody | undefined {
  if (error instanceof AxiosError) return error.response?.data as ApiErrorBody;
  if (typeof error === "object" && error !== null && "response" in error) {
    return (error as { response?: { data?: ApiErrorBody } }).response?.data;
  }
  return undefined;
}

/** Câu tiếng Việt cho một mã lỗi, hoặc `undefined` nếu mã chưa có trong bảng. */
export function messageForCode(code: string | undefined): string | undefined {
  if (!code) return undefined;
  return ERROR_MESSAGES[code as ApiErrorCode];
}

/** Một mặt hàng thiếu khi đóng gói. */
export interface ShortStockLine {
  label: string;
  needed: number;
  onShelf: number;
}

/** Kiểm tra một phần tử `errors` có đúng hình dạng `ShortStockLine` không. */
function isShortStockLine(value: unknown): value is ShortStockLine {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.label === "string" && typeof v.needed === "number" && typeof v.onShelf === "number";
}

/** Danh sách hàng thiếu trong lỗi `INSUFFICIENT_STOCK` khi đóng gói. */
export function shortStockLinesOf(error: unknown): ShortStockLine[] {
  const body = getApiErrorBody(error);
  if (body?.code !== "INSUFFICIENT_STOCK" || !Array.isArray(body.errors)) return [];
  return body.errors.filter(isShortStockLine);
}

/** `STOCK_MOVEMENT_CONFLICT`: hai người thao tác cùng lúc trên một phiếu; màn hình nên tải lại. */
export function isStockMovementConflict(error: unknown): boolean {
  return getApiErrorBody(error)?.code === "STOCK_MOVEMENT_CONFLICT";
}

/** Đọc `paid` và `grandTotal` từ lỗi `ORDER_TOTAL_BELOW_PAID`. */
export function totalBelowPaidOf(error: unknown): { paid: number; grandTotal: number } | null {
  const body = getApiErrorBody(error) as (ApiErrorBody & Record<string, unknown>) | undefined;
  if (body?.code !== "ORDER_TOTAL_BELOW_PAID") return null;
  const { paid, grandTotal } = body;
  if (typeof paid !== "number" || typeof grandTotal !== "number") return null;
  return { paid, grandTotal };
}

/** Chênh lệch tiền backend trả kèm mã lỗi: `{ held, amount, difference }`. */
export interface MoneyGap {
  held: number;
  amount: number;
  difference: number;
}

function moneyGapAt(error: unknown, code: ApiErrorCode, key: string): MoneyGap | null {
  const body = getApiErrorBody(error) as (ApiErrorBody & Record<string, unknown>) | undefined;
  if (body?.code !== code) return null;
  const gap = body[key] as Partial<MoneyGap> | undefined;
  if (typeof gap?.held !== "number" || typeof gap.amount !== "number") return null;
  return { held: gap.held, amount: gap.amount, difference: gap.amount - gap.held };
}

/** `ORDER_DEPOSIT_CHANGED` (A-8): sửa đổi làm tiền cọc lệch khỏi số tiền đã thu. */
export function depositChangeOf(error: unknown): MoneyGap | null {
  return moneyGapAt(error, "ORDER_DEPOSIT_CHANGED", "deposit");
}

/** `ORDER_REMITTANCE_AMOUNT_MISMATCH` (A-10): số chủ shop đếm không khớp số shipper đã thu. */
export function remittanceGapOf(error: unknown): MoneyGap | null {
  return moneyGapAt(error, "ORDER_REMITTANCE_AMOUNT_MISMATCH", "remittance");
}

/** Một lỗi của file nhập hàng hoá; `row` null là lỗi của cả file. */
export interface ImportRowError {
  row: number | null;
  column: string | null;
  message: string;
}

function isImportRowError(value: unknown): value is ImportRowError {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.message === "string" && (v.row === null || typeof v.row === "number");
}

/** Các lỗi theo dòng của `POST /products/import` và `POST /orders/import`; rỗng nếu không phải lỗi của file import. */
const IMPORT_ERROR_CODES: ReadonlySet<string> = new Set([
  "PRODUCT_IMPORT_FILE_INVALID",
  "PRODUCT_IMPORT_ROWS_INVALID",
  "ORDER_IMPORT_FILE_INVALID",
  "ORDER_IMPORT_ROWS_INVALID",
]);

export function importErrorsOf(error: unknown): { errors: ImportRowError[]; total: number } {
  const body = getApiErrorBody(error) as (ApiErrorBody & { errorCount?: number }) | undefined;
  if (
    !body?.code ||
    !IMPORT_ERROR_CODES.has(body.code) ||
    !Array.isArray(body.errors)
  ) {
    return { errors: [], total: 0 };
  }
  const errors = body.errors.filter(isImportRowError);
  return { errors, total: body.errorCount ?? errors.length };
}

/** Một loại dữ liệu còn gắn với chi nhánh/kho nên chưa xoá được. */
export interface LocationBlocker {
  key: string;
  label: string;
  count: number;
}

function isLocationBlocker(value: unknown): value is LocationBlocker {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.label === "string" && typeof v.count === "number";
}

/** Câu "chưa xoá được vì còn: ..." từ lỗi `LOCATION_HAS_DEPENDENTS`; `undefined` với lỗi khác. */
export function locationBlockersMessage(error: unknown, noun: string): string | undefined {
  const body = getApiErrorBody(error);
  if (body?.code !== "LOCATION_HAS_DEPENDENTS" || !Array.isArray(body.errors)) return undefined;
  const list = body.errors.filter(isLocationBlocker).map((b) => `${b.count} ${b.label}`);
  if (list.length === 0) return undefined;
  return `Chưa thể xoá ${noun} vì vẫn còn: ${list.join("; ")}. Hãy xử lý xong các mục này rồi thử lại.`;
}
