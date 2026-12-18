"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { customerApi } from "@/lib/api/customer";
import { getApiErrorBody, messageForCode } from "@/lib/api/error-codes";
import type { Customer, CustomerGender } from "@/types/customer";

interface EditCustomerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
  onSaved: (customer: Customer) => void;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Sửa nhanh khách đang chọn trên form tạo đơn: tên, SĐT, email, địa chỉ, giới tính. */
export function EditCustomerDialog({
  open,
  onOpenChange,
  customerId,
  onSaved,
}: EditCustomerDialogProps) {
  // Dialog chỉ được gắn khi mở (xem CustomerPicker) nên mỗi lần mở bắt đầu ở trạng thái đang nạp.
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [gender, setGender] = React.useState<CustomerGender>("OTHER");
  const [attempted, setAttempted] = React.useState(false);

  // Nạp lại từ server mỗi lần mở: khách có thể vừa được sửa ở màn khác, và danh sách tìm kiếm không đủ trường.
  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    customerApi
      .getById(customerId)
      .then((customer) => {
        if (cancelled) return;
        setName(customer.name);
        setPhone(customer.phone);
        setEmail(customer.email);
        setAddress(customer.address);
        setGender(customer.gender);
      })
      .catch(() => {
        if (cancelled) return;
        toast.error("Không tải được thông tin khách hàng");
        onOpenChange(false);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, customerId, onOpenChange]);

  const errors = {
    name:
      name.trim().length < 2
        ? "Tên khách hàng phải có ít nhất 2 ký tự."
        : undefined,
    phone: /^[0-9+]{9,15}$/.test(phone.replace(/\s/g, ""))
      ? undefined
      : "Số điện thoại hợp lệ phải từ 9 đến 15 chữ số.",
    email:
      email.trim() && !EMAIL.test(email.trim())
        ? "Email không hợp lệ."
        : undefined,
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setAttempted(true);
    if (errors.name || errors.phone || errors.email) return;
    setSaving(true);
    try {
      const updated = await customerApi.update(customerId, {
        name: name.trim(),
        phone: phone.replace(/\s/g, ""),
        // null xoá email đã lưu; bỏ trống nghĩa là khách không nhận hoá đơn điện tử.
        email: email.trim() || null,
        address: address.trim() || undefined,
        gender,
      });
      toast.success("Đã cập nhật khách hàng");
      onSaved(updated);
      onOpenChange(false);
    } catch (error) {
      const body = getApiErrorBody(error);
      toast.error(
        messageForCode(body?.code) ??
          body?.message ??
          "Cập nhật khách hàng thất bại",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">
            Chỉnh sửa khách hàng
          </DialogTitle>
          <DialogDescription>
            Thêm email để khách nhận hoá đơn điện tử khi đơn được giao.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="edit-customer-name">Họ và tên *</Label>
            <Input
              id="edit-customer-name"
              value={name}
              disabled={loading}
              onChange={(event) => setName(event.target.value)}
            />
            {attempted && errors.name && (
              <p className="text-sm text-destructive">{errors.name}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-customer-phone">Số điện thoại *</Label>
            <Input
              id="edit-customer-phone"
              inputMode="tel"
              value={phone}
              disabled={loading}
              onChange={(event) => setPhone(event.target.value)}
            />
            {attempted && errors.phone && (
              <p className="text-sm text-destructive">{errors.phone}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-customer-email">Email</Label>
            <Input
              id="edit-customer-email"
              type="email"
              inputMode="email"
              placeholder="khach@example.com"
              value={email}
              disabled={loading}
              onChange={(event) => setEmail(event.target.value)}
            />
            {attempted && errors.email && (
              <p className="text-sm text-destructive">{errors.email}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-customer-address">Địa chỉ</Label>
            <Input
              id="edit-customer-address"
              value={address}
              disabled={loading}
              onChange={(event) => setAddress(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Giới tính</Label>
            <RadioGroup
              value={gender}
              onValueChange={(value) => setGender(value as CustomerGender)}
              className="flex gap-6"
            >
              {(
                [
                  ["MALE", "Nam"],
                  ["FEMALE", "Nữ"],
                  ["OTHER", "Khác"],
                ] as const
              ).map(([value, label]) => (
                <div key={value} className="flex items-center gap-2">
                  <RadioGroupItem
                    id={`edit-customer-gender-${value}`}
                    value={value}
                  />
                  <Label
                    htmlFor={`edit-customer-gender-${value}`}
                    className="cursor-pointer font-normal"
                  >
                    {label}
                  </Label>
                </div>
              ))}
            </RadioGroup>
          </div>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Hủy bỏ
            </Button>
            <Button type="submit" disabled={saving || loading}>
              {saving ? "Đang lưu..." : "Lưu thay đổi"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
