/**
 * Integration & unit tests for built-in <AccountCenter /> UI and Headless hooks.
 */
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountCenter } from "../components/account-center";
import { AccountCenterError } from "../error";
import {
  useAccountCenterMenuState,
  useAvatarCropper,
  useChangePasswordForm,
  useEditProfileForm,
} from "../hooks";
import * as useIsMobileModule from "../hooks/use-is-mobile";
import type { AccountCenterAdapter, AccountProfile } from "../types";

const BASE_PROFILE: AccountProfile = {
  subject: "u-001",
  username: "zhangsan",
  nickname: "张三",
  email: "zhangsan@example.com",
  avatarUrl: "https://cdn.example.com/avatar.jpg",
  capabilities: { avatarUpload: true, passwordChange: true },
  degradedReasons: [],
};

function createAdapter(overrides: Partial<AccountCenterAdapter> = {}): AccountCenterAdapter {
  return {
    getProfile: vi.fn().mockResolvedValue(BASE_PROFILE),
    patchProfile: vi.fn().mockImplementation(async (patch) => ({
      ...BASE_PROFILE,
      ...patch,
    })),
    uploadAvatar: vi.fn().mockResolvedValue({ avatarUrl: "https://cdn.example.com/new.jpg" }),
    changePassword: vi.fn().mockResolvedValue({ ok: true, reauthRequired: true }),
    logout: vi.fn().mockResolvedValue({ logoutUrl: "/login" }),
    ...overrides,
  };
}

function createWrapper() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(useIsMobileModule, "useIsMobile").mockReturnValue(false);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Built-in <AccountCenter /> component", () => {
  it("renders trigger button, avatar image, and placeholder fallback", async () => {
    const adapter = createAdapter({
      getProfile: vi.fn().mockResolvedValue({ ...BASE_PROFILE, avatarUrl: null }),
    });
    const Wrapper = createWrapper();
    render(
      <Wrapper>
        <AccountCenter adapter={adapter} />
      </Wrapper>,
    );

    const trigger = screen.getByRole("button", { name: "账户菜单" });
    expect(trigger).toBeInTheDocument();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    const fallback = screen.getByRole("img", { name: "用户头像" });
    expect(fallback.tagName).toBe("SPAN");

    const adapterWithAvatar = createAdapter();
    render(
      <Wrapper>
        <AccountCenter adapter={adapterWithAvatar} />
      </Wrapper>,
    );
    await waitFor(() => {
      const img = screen.getByAltText("用户头像");
      expect(img).toHaveAttribute("src", "https://cdn.example.com/avatar.jpg");
    });
  });

  it("shows error fallback and retries profile load on clicking retry", async () => {
    const getProfile = vi
      .fn()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(BASE_PROFILE);
    const adapter = createAdapter({ getProfile });
    const Wrapper = createWrapper();
    render(
      <Wrapper>
        <AccountCenter adapter={adapter} />
      </Wrapper>,
    );

    fireEvent.click(screen.getByRole("button", { name: "账户菜单" }));
    expect(await screen.findByText("未获取到用户信息")).toBeInTheDocument();

    const retryBtn = screen.getByRole("button", { name: "重试加载资料" });
    fireEvent.click(retryBtn);
    await waitFor(() => expect(screen.getByText("张三")).toBeInTheDocument());
    expect(getProfile).toHaveBeenCalledTimes(2);
  });

  it("opens desktop popover menu, supports arrow navigation and Escape close", async () => {
    const adapter = createAdapter();
    const Wrapper = createWrapper();
    render(
      <Wrapper>
        <AccountCenter adapter={adapter} />
      </Wrapper>,
    );

    await screen.findByAltText("用户头像");
    const trigger = screen.getByRole("button", { name: "账户菜单" });
    fireEvent.click(trigger);

    expect(await screen.findByText("张三")).toBeInTheDocument();
    expect(screen.getByText("用户名: zhangsan")).toBeInTheDocument();

    const editItem = screen.getByRole("menuitem", { name: "编辑资料" });
    const passwordItem = screen.getByRole("menuitem", { name: "修改密码" });
    await waitFor(() => expect(editItem).toHaveFocus());

    fireEvent.keyDown(editItem, { key: "ArrowDown" });
    expect(passwordItem).toHaveFocus();

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(trigger).toHaveAttribute("aria-expanded", "false"));
  });

  it("gates password change and avatar upload based on server capabilities", async () => {
    const adapter = createAdapter({
      getProfile: vi.fn().mockResolvedValue({
        ...BASE_PROFILE,
        capabilities: { avatarUpload: false, passwordChange: false },
      }),
    });
    const Wrapper = createWrapper();
    render(
      <Wrapper>
        <AccountCenter adapter={adapter} />
      </Wrapper>,
    );

    fireEvent.click(screen.getByRole("button", { name: "账户菜单" }));
    const editItem = await screen.findByRole("menuitem", { name: "编辑资料" });
    await waitFor(() => expect(editItem).not.toBeDisabled());
    expect(screen.getByRole("menuitem", { name: "修改密码" })).toBeDisabled();

    fireEvent.click(editItem);
    const changeAvatarBtn = await screen.findByRole("button", { name: "更换头像" });
    expect(changeAvatarBtn).toBeDisabled();
  });

  it("disables save when form is unchanged and submits changed profile fields on Enter", async () => {
    const adapter = createAdapter();
    const onNotify = vi.fn();
    const Wrapper = createWrapper();
    render(
      <Wrapper>
        <AccountCenter adapter={adapter} onNotify={onNotify} />
      </Wrapper>,
    );

    fireEvent.click(screen.getByRole("button", { name: "账户菜单" }));
    const editItem = await screen.findByRole("menuitem", { name: "编辑资料" });
    await waitFor(() => expect(editItem).not.toBeDisabled());
    fireEvent.click(editItem);

    const saveBtn = await screen.findByRole("button", { name: "保存" });
    expect(saveBtn).toBeDisabled();

    const nicknameInput = screen.getByLabelText("显示名称");
    fireEvent.change(nicknameInput, { target: { value: "李四" } });
    expect(saveBtn).not.toBeDisabled();

    fireEvent.submit(nicknameInput.closest("form")!);

    await waitFor(() => {
      expect(adapter.patchProfile).toHaveBeenCalledWith({ nickname: "李四" });
      expect(onNotify).toHaveBeenCalledWith({ type: "success", message: "资料已更新" });
    });
  });

  it("updates live password rule indicators calmly and submits Change Password dialog", async () => {
    const current = window.location;
    Object.defineProperty(window, "location", { configurable: true, value: { href: "" } });
    try {
      const adapter = createAdapter();
      const onNotify = vi.fn();
      const Wrapper = createWrapper();
      render(
        <Wrapper>
          <AccountCenter adapter={adapter} onNotify={onNotify} />
        </Wrapper>,
      );

      fireEvent.click(screen.getByRole("button", { name: "账户菜单" }));
      const pwItem = await screen.findByRole("menuitem", { name: "修改密码" });
      await waitFor(() => expect(pwItem).not.toBeDisabled());
      fireEvent.click(pwItem);

      fireEvent.change(await screen.findByLabelText("原密码"), { target: { value: "OldPass1" } });
      expect(screen.getByText("8 位以上").parentElement).toHaveAttribute("data-satisfied", "false");

      fireEvent.change(screen.getByLabelText("新密码"), { target: { value: "NewPass2" } });
      expect(screen.getByText("8 位以上").parentElement).toHaveAttribute("data-satisfied", "true");
      expect(screen.getByText("含字母和数字").parentElement).toHaveAttribute("data-satisfied", "true");
      expect(screen.getByText("与原密码不同").parentElement).toHaveAttribute("data-satisfied", "true");

      fireEvent.change(screen.getByLabelText("确认新密码"), { target: { value: "Mismatch3" } });
      fireEvent.click(screen.getByRole("button", { name: "确认修改" }));

      expect(await screen.findByRole("alert")).toHaveTextContent("两次输入的新密码不一致");
      expect(adapter.changePassword).not.toHaveBeenCalled();

      fireEvent.change(screen.getByLabelText("确认新密码"), { target: { value: "NewPass2" } });
      fireEvent.click(screen.getByRole("button", { name: "确认修改" }));

      await waitFor(() => {
        expect(adapter.changePassword).toHaveBeenCalledWith({
          oldPassword: "OldPass1",
          newPassword: "NewPass2",
        });
        expect(adapter.logout).toHaveBeenCalledOnce();
        expect(window.location.href).toBe("/login");
      });
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: current });
    }
  });

  it("opens logout confirmation dialog and navigates on confirm", async () => {
    const current = window.location;
    Object.defineProperty(window, "location", { configurable: true, value: { href: "" } });
    try {
      const adapter = createAdapter();
      const Wrapper = createWrapper();
      render(
        <Wrapper>
          <AccountCenter adapter={adapter} />
        </Wrapper>,
      );

      fireEvent.click(screen.getByRole("button", { name: "账户菜单" }));
      fireEvent.click(await screen.findByRole("menuitem", { name: "退出系统" }));

      expect(await screen.findByRole("dialog", { name: "确认退出" })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "退出系统" }));

      await waitFor(() => {
        expect(adapter.logout).toHaveBeenCalledOnce();
        expect(window.location.href).toBe("/login");
      });
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: current });
    }
  });

  it("renders mobile drawer menu when useIsMobile returns true", async () => {
    vi.spyOn(useIsMobileModule, "useIsMobile").mockReturnValue(true);
    const adapter = createAdapter();
    const Wrapper = createWrapper();
    render(
      <Wrapper>
        <AccountCenter adapter={adapter} />
      </Wrapper>,
    );

    fireEvent.click(screen.getByRole("button", { name: "账户菜单" }));
    expect(await screen.findByRole("dialog", { name: "账户菜单" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "退出系统" })).toBeInTheDocument();
  });

  it("uses injected adapter without invoking globalThis.fetch", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const adapter = createAdapter();
    const Wrapper = createWrapper();
    render(
      <Wrapper>
        <AccountCenter adapter={adapter} />
      </Wrapper>,
    );

    await waitFor(() => expect(adapter.getProfile).toHaveBeenCalledOnce());
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("Headless AccountCenter hooks", () => {
  it("useAccountCenterMenuState manages profile state, capabilities, modal transitions, and logout", async () => {
    const current = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { href: "" },
    });
    try {
      const adapter = createAdapter();
      const wrapper = createWrapper();
      const { result } = renderHook(
        () => useAccountCenterMenuState({ adapter }),
        { wrapper },
      );

      expect(result.current.summaryLabel).toBe("加载中…");
      expect(result.current.profileActionDisabled).toBe(true);

      await waitFor(() => expect(result.current.profile?.username).toBe("zhangsan"));
      expect(result.current.summaryLabel).toBe("张三");
      expect(result.current.profileActionDisabled).toBe(false);
      expect(result.current.canUploadAvatar).toBe(true);
      expect(result.current.canChangePassword).toBe(true);

      act(() => result.current.setMenuOpen(true));
      expect(result.current.menuOpen).toBe(true);

      act(() => result.current.openEdit());
      expect(result.current.menuOpen).toBe(false);
      expect(result.current.editOpen).toBe(true);

      act(() => result.current.closeEdit());
      expect(result.current.editOpen).toBe(false);

      act(() => result.current.openPassword());
      expect(result.current.passwordOpen).toBe(true);

      act(() => result.current.openLogoutConfirm());
      expect(result.current.logoutConfirmOpen).toBe(true);

      await act(async () => {
        await result.current.confirmLogout();
      });
      expect(adapter.logout).toHaveBeenCalledOnce();
      expect(window.location.href).toBe("/login");
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: current });
    }
  });

  it("useEditProfileForm validates fields and submits only changed fields", async () => {
    const adapter = createAdapter();
    const wrapper = createWrapper();
    const onSuccess = vi.fn();

    const { result } = renderHook(
      () => useEditProfileForm({ adapter, open: true, onSuccess }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.form.nickname).toBe("张三"));

    act(() => result.current.updateField("email", "not-an-email"));
    await act(async () => {
      expect(await result.current.submit()).toBe(false);
    });
    expect(result.current.formError).toBe("请输入完整的邮箱地址");
    expect(adapter.patchProfile).not.toHaveBeenCalled();

    act(() => {
      result.current.updateField("email", "zhangsan@example.com");
      result.current.updateField("nickname", "李四");
    });

    await act(async () => {
      expect(await result.current.submit()).toBe(true);
    });
    expect(adapter.patchProfile).toHaveBeenCalledWith({ nickname: "李四" });
    expect(onSuccess).toHaveBeenCalledWith("资料已更新");
  });

  it("useChangePasswordForm validates password rules and handles uncertain 502/504 errors", async () => {
    const adapter = createAdapter({
      changePassword: vi.fn().mockRejectedValue(
        new AccountCenterError({
          code: "UPSTREAM_ERROR",
          message: "请求结果不确定，请勿自动重试",
          retryable: false,
          status: 504,
        }),
      ),
    });
    const wrapper = createWrapper();
    const onError = vi.fn();

    const { result } = renderHook(
      () => useChangePasswordForm({ adapter, open: true, onError }),
      { wrapper },
    );

    act(() => {
      result.current.setOldPassword("OldPass123");
      result.current.setNewPassword("short");
      result.current.setConfirmPassword("short");
    });

    await act(async () => {
      expect(await result.current.submit()).toBe(false);
    });
    expect(result.current.error).toBe("新密码至少 8 位");
    expect(adapter.changePassword).not.toHaveBeenCalled();

    act(() => {
      result.current.setNewPassword("NewPass123");
      result.current.setConfirmPassword("NewPass123");
    });

    await act(async () => {
      expect(await result.current.submit()).toBe(false);
    });
    expect(result.current.error).toContain("密码修改结果暂时无法确认");
    expect(onError).toHaveBeenCalledOnce();
  });

  it("useAvatarCropper validates file types and updates pan/zoom state", async () => {
    const onError = vi.fn();
    const { result } = renderHook(() => useAvatarCropper({ open: true, onError }));

    const badFile = new File(["hello"], "bad.gif", { type: "image/gif" });
    await act(async () => {
      expect(await result.current.selectFile(badFile)).toBe(false);
    });
    expect(result.current.error).toBe("仅支持 JPG / PNG 格式");
    expect(onError).toHaveBeenCalledWith("仅支持 JPG / PNG 格式");

    act(() => result.current.setScale(1.8));
    expect(result.current.scale).toBe(1.8);
  });

  it("uses contain-fit baseSize, zooms around center, and renders identical preview and export canvases", async () => {
    let mockNaturalWidth = 2000;
    let mockNaturalHeight = 1000;

    class MockFileReader {
      result: string | ArrayBuffer | null = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsDataURL() {
        this.result = "data:image/jpeg;base64,ZmFrZQ==";
        this.onload?.();
      }
    }

    class MockImage {
      naturalWidth = mockNaturalWidth;
      naturalHeight = mockNaturalHeight;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        this.naturalWidth = mockNaturalWidth;
        this.naturalHeight = mockNaturalHeight;
        this.onload?.();
      }
    }

    const fillRect = vi.fn();
    const drawImage = vi.fn();
    const getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillStyle: "",
      fillRect,
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    const toBlobSpy = vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => {
      cb(new Blob(["cropped"], { type: "image/jpeg" }));
    });

    vi.stubGlobal("FileReader", MockFileReader);
    vi.stubGlobal("Image", MockImage);
    const originalDpr = window.devicePixelRatio;
    Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 1 });

    try {
      const { result } = renderHook(() => useAvatarCropper({ open: true }));
      const jpegFile = new File(["img"], "photo.jpg", { type: "image/jpeg" });

      await act(async () => {
        expect(await result.current.selectFile(jpegFile)).toBe(true);
      });
      // Contain-fit: 2000x1000 landscape fits entirely inside 240x240 as 240x120
      expect(result.current.baseSize).toEqual({ width: 240, height: 120 });
      expect(result.current.stageRect).toEqual({ x: 0, y: 60, width: 240, height: 120 });

      const stage = document.createElement("div");
      act(() => {
        result.current.stageProps.onPointerDown({
          clientX: 100,
          clientY: 100,
          pointerId: 1,
          currentTarget: stage,
        } as unknown as React.PointerEvent<HTMLElement>);
      });
      act(() => {
        result.current.stageProps.onPointerMove({
          clientX: 120,
          clientY: 90,
          pointerId: 1,
          currentTarget: stage,
        } as unknown as React.PointerEvent<HTMLElement>);
      });
      act(() => {
        result.current.stageProps.onPointerUp({
          pointerId: 1,
          currentTarget: stage,
        } as unknown as React.PointerEvent<HTMLElement>);
      });
      expect(result.current.offset).toEqual({ x: 20, y: -10 });

      // Zooming around crop-box center scales offset proportionally (20,-10 -> 30,-15)
      act(() => result.current.setScale(1.5));
      expect(result.current.offset).toEqual({ x: 30, y: -15 });

      const previewCanvas = document.createElement("canvas");
      result.current.renderPreview(previewCanvas);

      const expectedStageW = 240 * 1.5; // 360
      const expectedStageH = 120 * 1.5; // 180
      const expectedStageX = (240 - expectedStageW) / 2 + 30; // -30
      const expectedStageY = (240 - expectedStageH) / 2 - 15; // 15

      expect(fillRect).toHaveBeenLastCalledWith(0, 0, 240, 240);
      expect(drawImage).toHaveBeenLastCalledWith(
        expect.any(MockImage),
        expectedStageX,
        expectedStageY,
        expectedStageW,
        expectedStageH,
      );

      await act(async () => {
        const blob = await result.current.crop();
        expect(blob).toBeInstanceOf(Blob);
      });

      const ratio = 512 / 240;
      expect(fillRect).toHaveBeenLastCalledWith(0, 0, 512, 512);
      expect(drawImage).toHaveBeenLastCalledWith(
        expect.any(MockImage),
        expectedStageX * ratio,
        expectedStageY * ratio,
        expectedStageW * ratio,
        expectedStageH * ratio,
      );

      // Portrait image (1000x2000) contain-fits inside 240x240 -> baseSize 120x240
      mockNaturalWidth = 1000;
      mockNaturalHeight = 2000;
      await act(async () => {
        expect(await result.current.selectFile(jpegFile)).toBe(true);
      });
      expect(result.current.baseSize).toEqual({ width: 120, height: 240 });
      expect(result.current.stageRect).toEqual({ x: 60, y: 0, width: 120, height: 240 });
    } finally {
      Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: originalDpr });
      getContextSpy.mockRestore();
      toBlobSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("renders a square cropper frame with canvas preview in AccountCenter", async () => {
    class MockFileReader {
      result: string | ArrayBuffer | null = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsDataURL() {
        this.result = "data:image/jpeg;base64,ZmFrZQ==";
        this.onload?.();
      }
    }

    class MockImage {
      naturalWidth = 2000;
      naturalHeight = 1000;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        this.onload?.();
      }
    }

    const drawImage = vi.fn();
    const getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillStyle: "",
      fillRect: vi.fn(),
      drawImage,
    } as unknown as CanvasRenderingContext2D);

    vi.stubGlobal("FileReader", MockFileReader);
    vi.stubGlobal("Image", MockImage);

    try {
      const adapter = createAdapter();
      const Wrapper = createWrapper();
      render(
        <Wrapper>
          <AccountCenter adapter={adapter} />
        </Wrapper>,
      );

      fireEvent.click(screen.getByRole("button", { name: "账户菜单" }));
      const editItem = await screen.findByRole("menuitem", { name: "编辑资料" });
      await waitFor(() => expect(editItem).not.toBeDisabled());
      fireEvent.click(editItem);

      fireEvent.click(await screen.findByRole("button", { name: "更换头像" }));
      await screen.findByRole("dialog", { name: "裁剪头像" });

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const jpegFile = new File(["img"], "photo.jpg", { type: "image/jpeg" });
      fireEvent.change(fileInput, { target: { files: [jpegFile] } });

      const previewCanvas = await screen.findByRole("img", { name: "裁剪预览" });
      expect(previewCanvas.tagName).toBe("CANVAS");
      await waitFor(() => expect(drawImage).toHaveBeenCalled());

      const cropFrame = document.querySelector('[data-crop-frame="square"]') as HTMLElement | null;
      expect(cropFrame).not.toBeNull();
      expect(cropFrame?.style.borderRadius).not.toBe("9999px");
    } finally {
      getContextSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
