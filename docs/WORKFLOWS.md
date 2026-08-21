# Luồng nghiệp vụ

## Ticket thông thường

```text
Tạo ticket
→ Đơn vị tiếp nhận/liên hệ
→ Hẹn hoặc cập nhật tiến độ
→ Thực hiện
→ Unit User xác nhận doanh thu
→ COMPLETED
```

## Qaromi có Employee giao

```text
Tạo ticket Qaromi
→ PENDING (chờ bàn giao)
→ Employee xác nhận nhận hàng: HANDED_OVER
→ Employee xác nhận giao khách: DELIVERED
→ Unit User nhận tiền/đối soát, nhập doanh thu
→ delivery_status=SETTLED và ticket.status=COMPLETED
```

Hai trạng thái độc lập:

- `tickets.status`: xử lý khách hàng và kết quả doanh thu.
- `ticket_deliveries.delivery_status`: hành trình giao và đối soát cước.

Employee không được chốt doanh thu hoặc tự hoàn thành ticket.

## Hủy ticket

```text
Đang xử lý
→ Người có quyền nhập lý do và yêu cầu hủy (CANCEL_REQ)
→ Manager/Admin phê duyệt: CANCELLED
hoặc từ chối: quay lại CHUA_LIEN_LAC
```

