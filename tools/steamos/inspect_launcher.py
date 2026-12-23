#!/usr/bin/env python3
"""Read-only SteamOS launcher shortcut inspection."""

import sys

sys.dont_write_bytecode = True

import argparse
import json
import os
import re
import stat
import struct
from pathlib import Path


BUILDS = {
    "production": ("POE2Launcher", "poe2-kakao-launcher.exe"),
    "test": ("POE2LauncherTest", "poe2-kakao-launcher-test.exe"),
}
SETUP = re.compile(
    r"(?:poe2-kakao-launcher(?P<test>-test)?(?:-[^/\\]+)?-setup|"
    r"(?P<build>POE2-Launcher\.v\d+(?:\.\d+){3}))(?: ?\(\d+\))?\.exe",
    re.IGNORECASE,
)
STATUS = {
    "installed": "설치 확인",
    "multiple_installed": "여러 개 설치 확인",
    "setup_registered_not_installed": "설치 프로그램 등록됨 / 설치 파일 미발견",
    "not_found": "발견되지 않음",
    "ambiguous": "확인 필요",
    "multiple_profiles": "여러 Steam 프로필",
}
MANUAL = {
    "multiple_installed": "Steam에서 사용할 바로가기와 설치 경로를 확인해 주세요.",
    "installed": "같은 기존 바로가기의 속성에서 아래 두 값만 변경하세요. 새 바로가기를 만들지 마세요.",
    "setup_registered_not_installed": "Steam에서 기존 설치 프로그램 바로가기의 호환성을 선택하고 실행해 설치한 뒤 다시 검사하세요.",
    "not_found": "이 빌드를 설치하려면 Steam에서 설치 프로그램을 외부 게임으로 추가하고 호환성을 설정한 뒤 설치하세요.",
    "ambiguous": "Steam UI에서 기존 바로가기와 설치 위치를 직접 확인한 뒤 다시 검사하세요. prefix를 이동·삭제·병합하지 마세요.",
    "multiple_profiles": "Steam UI에서 현재 계정과 기존 바로가기를 직접 확인하세요. 대상 프로필이 확실해질 때까지 자동 경로 안내를 사용하지 마세요.",
}


def binary_shortcuts(data):
    """Parse binary KeyValues shortcut records, including stored unsigned appids."""
    pos = 0

    def take(count):
        nonlocal pos
        if pos + count > len(data):
            raise ValueError("truncated binary VDF")
        result = data[pos:pos + count]
        pos += count
        return result

    def string():
        nonlocal pos
        end = data.index(b"\0", pos)
        result = data[pos:end].decode("utf-8")
        pos = end + 1
        return result

    def obj():
        result = {}
        while True:
            kind = take(1)[0]
            if kind == 8:
                return result
            key = string().lower()
            if key in result:
                raise ValueError("duplicate binary VDF key")
            if kind == 0:
                value = obj()
            elif kind == 1:
                value = string()
            elif kind == 2:
                value = struct.unpack("<I", take(4))[0]
            elif kind in (3, 4, 6):
                value = take(4)
            elif kind == 7:
                value = take(8)
            else:
                raise ValueError("unsupported binary VDF type")
            result[key] = value

    root = obj()
    if pos != len(data) or set(root) != {"shortcuts"}:
        raise ValueError("invalid shortcuts root")
    records = root["shortcuts"]
    if not isinstance(records, dict) or any(
        not isinstance(value, dict) for value in records.values()
    ):
        raise ValueError("invalid shortcuts records")
    return list(records.values())


def text_vdf(text):
    token = re.compile(r'\s+|//[^\r\n]*|"(?:\\.|[^"\\])*"|[{}]|[^\s{}"]+')
    tokens = []
    pos = 0
    while pos < len(text):
        match = token.match(text, pos)
        if match is None:
            raise ValueError("invalid text VDF")
        pos = match.end()
        value = match.group()
        if value.isspace() or value.startswith("//"):
            continue
        if value.startswith('"'):
            value = re.sub(r'\\(["\\])', r'\1', value[1:-1])
            tokens.append(("value", value))
        else:
            tokens.append((value if value in "{}" else "value", value))
    iterator = iter(tokens)

    def obj(nested=False):
        result = {}
        for kind, key in iterator:
            if kind == "}" and nested:
                return result
            if kind != "value" or key.lower() in result:
                raise ValueError("invalid text VDF key")
            kind, value = next(iterator, (None, None))
            if kind == "{":
                value = obj(True)
            elif kind != "value":
                raise ValueError("invalid text VDF value")
            result[key.lower()] = value
        if nested:
            raise ValueError("unclosed text VDF object")
        return result

    return obj()


def removable_mounts(text):
    result = {}
    for line in text.splitlines():
        before, separator, after = line.partition(" - ")
        left, right = before.split(), after.split()
        if not separator or len(left) < 6 or len(right) < 3:
            raise ValueError("invalid mountinfo")
        path = re.sub(r"\\([0-7]{3})", lambda m: chr(int(m[1], 8)), left[4])
        sd = right[1].startswith("/dev/mmcblk")
        if sd or path.startswith(("/run/media/", "/media/")):
            result[path] = {
                "path": path,
                "kind": "sd" if sd else "removable",
                "filesystem": right[0],
                "read_only": "ro" in left[5].split(",") or "ro" in right[2].split(","),
            }
    return list(result.values())


def shortcut_references(record):
    references = {}
    for field in ("exe", "startdir"):
        value = record.get(field, "")
        if not isinstance(value, str):
            raise ValueError("invalid shortcut path")
        value = value.strip().strip('"').rstrip("/\\")
        name = re.split(r"[/\\]", value)[-1]
        setup = SETUP.fullmatch(name)
        if setup:
            channel = "test" if setup.group("test") or setup.group("build") else "production"
            references.setdefault(channel, []).append(("setup", value))
        else:
            for channel, (directory, exe) in BUILDS.items():
                if name.lower() in (directory.lower(), exe.lower()):
                    references.setdefault(channel, []).append((field, value))
    return references


class Inspection:
    def __init__(self):
        self.errors = set()
        self.profile_ids = set()

    def exists(self, path, kind, label):
        try:
            mode = path.stat().st_mode
            return kind(mode)
        except (FileNotFoundError, NotADirectoryError):
            return False
        except OSError:
            self.errors.add(label + ": 접근 실패")
            return False

    def directory(self, path, label):
        return self.exists(path, stat.S_ISDIR, label)

    def file(self, path, label):
        return self.exists(path, stat.S_ISREG, label)

    def children(self, path, label):
        if not self.directory(path, label):
            return []
        try:
            return sorted(path.iterdir())
        except OSError:
            self.errors.add(label + ": 목록 읽기 실패")
            return []

    def canonical(self, path, label):
        try:
            return path.resolve()
        except (OSError, RuntimeError):
            self.errors.add(label + ": 경로 확인 실패")
            return path.absolute()

    def read(self, path, parser, label, required=False):
        if not self.file(path, label):
            if required:
                self.errors.add(label + ": 파일 없음 또는 접근 실패")
            return None
        try:
            before = path.stat()
            data = path.read_bytes()
            after = path.stat()
            if (before.st_size, before.st_mtime_ns, before.st_ino) != (
                after.st_size, after.st_mtime_ns, after.st_ino
            ):
                self.errors.add(label + ": 검사 중 변경됨")
                return None
            return parser(data)
        except (OSError, ValueError, RecursionError):
            self.errors.add(label + ": 읽기 또는 형식 확인 실패")
            return None

    def private_path(self, value):
        value = str(value)
        for profile_id in sorted(self.profile_ids, key=len, reverse=True):
            value = re.sub(r"(?<!\d)" + re.escape(profile_id) + r"(?!\d)", "[프로필]", value)
        return re.sub(r"(?<!\d)7656119\d{10}(?!\d)", "[프로필]", value)


def prerequisite_notes(tools, runtimes):
    """설치 전 점검 안내. 이름만 보고 판단하므로 안내일 뿐 보증이 아니다."""
    notes = []
    if not tools:
        notes.append(
            "Proton 호환 도구가 발견되지 않았습니다. Steam 바로가기 속성의 호환성에서 "
            "Proton Experimental 또는 Proton 9.0 이상을 선택하면 Steam이 설치합니다."
        )
    if not runtimes:
        notes.append(
            "Steam Linux Runtime 폴더가 발견되지 않았습니다. 호환 도구를 처음 선택하면 "
            "Steam이 필요한 런타임을 함께 받을 수 있습니다. 설치가 끝났는지 Steam에서 확인하세요."
        )
    return notes


def inspect_system(home, mountinfo, xdg_data=None):
    scan = Inspection()
    mounts = scan.read(
        mountinfo, lambda data: removable_mounts(data.decode("utf-8")),
        "마운트 정보", required=True,
    ) or []
    roots = set()
    root_paths = [
        home / ".local/share/Steam", home / ".steam/steam", home / ".steam/root",
        home / ".steam/debian-installation",
    ]
    if xdg_data:
        root_paths.append(xdg_data / "Steam")
    for path in root_paths:
        if scan.directory(path, "Steam 루트"):
            roots.add(scan.canonical(path, "Steam 루트"))

    libraries = set(roots)
    for root in sorted(roots):
        folders = root / "steamapps/libraryfolders.vdf"
        if not scan.file(folders, "라이브러리 설정"):
            folders = root / "config/libraryfolders.vdf"
        config = scan.read(
            folders, lambda data: text_vdf(data.decode("utf-8-sig")), "라이브러리 설정",
        )
        if config is None:
            continue
        entries = config.get("libraryfolders")
        if not isinstance(entries, dict):
            scan.errors.add("라이브러리 설정: 형식 확인 실패")
            continue
        for key, entry in entries.items():
            if not key.isdigit():
                continue
            value = entry.get("path") if isinstance(entry, dict) else entry
            if not isinstance(value, str) or not Path(value).is_absolute():
                scan.errors.add("라이브러리 설정: 경로 확인 실패")
                continue
            library = Path(value)
            if scan.directory(library / "steamapps", "등록 라이브러리"):
                libraries.add(scan.canonical(library, "등록 라이브러리"))
            else:
                scan.errors.add("등록 라이브러리: 마운트 또는 접근 상태 확인 필요")

    for mount in mounts:
        path = Path(mount["path"])
        for candidate in [path, *scan.children(path, "이동식 저장소")]:
            if scan.directory(candidate / "steamapps", "이동식 라이브러리"):
                libraries.add(scan.canonical(candidate, "이동식 라이브러리"))

    tools = set()
    for parent in [
        *(library / "steamapps/common" for library in libraries),
        *(root / "compatibilitytools.d" for root in roots),
        home / ".steam/compatibilitytools.d",
    ]:
        for child in scan.children(parent, "Proton 도구"):
            if scan.file(child / "proton", "Proton 도구") and scan.file(
                child / "toolmanifest.vdf", "Proton 도구"
            ):
                tools.add(scan.canonical(child, "Proton 도구"))

    runtimes = set()
    for library in libraries:
        for child in scan.children(library / "steamapps/common", "Steam Linux Runtime"):
            if child.name.startswith("SteamLinuxRuntime_") and scan.directory(
                child, "Steam Linux Runtime"
            ):
                runtimes.add(scan.canonical(child, "Steam Linux Runtime"))

    profiles = set()
    for root in roots:
        for child in scan.children(root / "userdata", "Steam 프로필"):
            if child.name.isascii() and child.name.isdigit() and scan.directory(child, "Steam 프로필"):
                scan.profile_ids.add(child.name)
                profiles.add(scan.canonical(child, "Steam 프로필"))

    shortcuts = {channel: [] for channel in BUILDS}
    profile_summary = []
    for index, profile in enumerate(sorted(profiles), 1):
        label = f"프로필 {index}"
        path = profile / "config/shortcuts.vdf"
        records = scan.read(path, binary_shortcuts, label + " 바로가기")
        count = 0
        for record in records or []:
            try:
                references = shortcut_references(record)
            except ValueError:
                scan.errors.add(label + " 바로가기: 경로 확인 실패")
                continue
            if references:
                count += 1
            for channel, refs in references.items():
                appid = record.get("appid")
                shortcuts[channel].append({
                    "profile": label, "appid": appid if isinstance(appid, int) else None,
                    "refs": refs, "conflict": len(references) != 1,
                })
        profile_summary.append({"profile": label, "launcher_shortcuts": count})

    prefixes = {}
    for library in libraries:
        for child in scan.children(library / "steamapps/compatdata", "compatdata"):
            if child.name.isascii() and child.name.isdigit() and scan.directory(child, "compatdata"):
                prefix = scan.canonical(child, "compatdata")
                prefixes.setdefault(prefix, set()).add(child.name)

    cases = []
    for channel, (directory, exe) in BUILDS.items():
        installed = {}
        for prefix in sorted(prefixes):
            target = prefix / "pfx/drive_c" / directory / exe
            if scan.file(target, "런처 설치 파일"):
                installed[prefix] = target
        records = shortcuts[channel]
        reasons = []
        selected = None
        evidence = []

        def match_prefixes(record):
            by_id = {prefix for prefix, ids in prefixes.items() if str(record["appid"]) in ids}
            by_path = set()
            for kind, value in record["refs"]:
                if kind == "setup" or not Path(value).is_absolute():
                    continue
                path = scan.canonical(Path(value), "바로가기 경로")
                for prefix in prefixes:
                    expected = prefix / "pfx/drive_c" / directory
                    if path in (scan.canonical(expected, "설치 경로"),
                                scan.canonical(expected / exe, "설치 경로")):
                        by_path.add(prefix)
            return by_id, by_path

        if len(records) > 1:
            matches = {}
            for record in records:
                by_id, by_path = match_prefixes(record)
                related = by_id | by_path
                if (record["conflict"] or len(related) != 1
                        or record["appid"] is None or record["appid"] in matches):
                    break
                matches[record["appid"]] = related.pop()
            if len(matches) == len(records) == len(installed) and set(matches.values()) == set(installed):
                status = "multiple_installed"
                for appid, prefix in matches.items():
                    evidence.append(f"바로가기 {appid} → {scan.private_path(installed[prefix])}")
            else:
                status = "ambiguous"
                reasons.append("바로가기와 설치 경로를 하나씩 연결할 수 없습니다.")
        elif not records:
            status = "ambiguous" if installed else "not_found"
            if installed:
                reasons.append("설치 파일은 있지만 연결된 바로가기를 확인하지 못했습니다.")
        else:
            record = records[0]
            by_id, by_path = match_prefixes(record)
            related = by_id | by_path
            if record["conflict"]:
                status = "ambiguous"
                reasons.append("대상과 시작 위치가 서로 다른 빌드를 참조합니다.")
            elif len(related) > 1:
                status = "ambiguous"
                reasons.append("바로가기 ID 또는 경로가 여러 prefix와 연결됩니다.")
            elif related and next(iter(related)) in installed:
                selected = next(iter(related))
                status = "installed"
                if by_id:
                    evidence.append("저장된 바로가기 appid와 실제 compatdata 폴더 일치")
                if by_path:
                    evidence.append("기존 바로가기 경로와 실제 설치 위치 일치")
            elif installed:
                status = "ambiguous"
                reasons.append("설치 파일은 있지만 바로가기와 prefix의 연결 근거가 없습니다.")
            elif any(kind == "setup" for kind, _ in record["refs"]):
                status = "setup_registered_not_installed"
            else:
                status = "ambiguous"
                reasons.append("설치된 런처를 참조하지만 실제 실행 파일을 찾지 못했습니다.")

        if selected is not None:
            target = installed[selected]
            start_in = str(target.parent) + os.sep
            if scan.private_path(target) != str(target) or scan.private_path(start_in) != start_in:
                status = "ambiguous"
                reasons.append("설치 경로에 프로필 식별자가 포함되어 경로를 표시할 수 없습니다.")
            elif any(char in str(target) for char in '"\r\n'):
                status = "ambiguous"
                reasons.append("설치 경로에 Steam 속성에 안전하게 표시할 수 없는 문자가 있습니다.")
        case = {
            "build": channel, "status": status, "shortcut_count": len(records),
            "profiles": sorted({record["profile"] for record in records}),
            "installed_candidates": [scan.private_path(path) for path in installed.values()],
            "evidence": evidence, "reasons": reasons,
        }
        if status == "installed":
            case["target"] = f'"{target}"'
            case["start_in"] = f'"{start_in}"'
        cases.append(case)

    for case in cases:
        if len(profiles) > 1:
            case["status"] = "multiple_profiles"
            case["reasons"].append("현재 Steam 계정을 읽기 전용 검사로 확정하지 못했습니다.")
        elif scan.errors:
            case["status"] = "ambiguous"
            case["reasons"].append("일부 검사에 실패하여 결과가 불완전합니다.")
        if case["status"] != "installed":
            case.pop("target", None)
            case.pop("start_in", None)
        case["manual_step"] = MANUAL[case["status"]]
    statuses = {case["status"] for case in cases}
    status = next(value for value in (
        "multiple_profiles", "ambiguous", "installed", "multiple_installed",
        "setup_registered_not_installed", "not_found",
    ) if value in statuses)

    return {
        "status": status,
        "steam_roots": [scan.private_path(path) for path in sorted(roots)],
        "libraries": [scan.private_path(path) for path in sorted(libraries)],
        "removable_mounts": [
            {**mount, "path": scan.private_path(mount["path"])} for mount in mounts
        ],
        "proton_tools": [
            {"kind": "GE-Proton" if path.name.lower().startswith("ge-proton") else "Proton",
             "path": scan.private_path(path)}
            for path in sorted(tools)
        ],
        "runtime_tools": [
            {"name": path.name, "path": scan.private_path(path)} for path in sorted(runtimes)
        ],
        "prerequisite_notes": prerequisite_notes(tools, runtimes),
        "profiles": profile_summary,
        "cases": cases,
        "warnings": sorted(scan.errors),
    }


def render(report):
    lines = [
        "POE2 런처 SteamOS 읽기 전용 검사",
        "전체 상태: " + STATUS[report["status"]],
    ]
    for key, title in (("steam_roots", "Steam 루트"), ("libraries", "라이브러리")):
        lines.append(title + ":")
        lines.extend("  " + value for value in report[key])
        if not report[key]:
            lines.append("  발견되지 않음")
    lines.append("마운트된 SD/이동식 저장소:")
    for mount in report["removable_mounts"]:
        kind = "SD" if mount["kind"] == "sd" else "이동식 (SD 여부 미확인)"
        mode = "읽기 전용" if mount["read_only"] else "읽기/쓰기"
        lines.append(f'  {kind}: {mount["path"]} ({mount["filesystem"]}, {mode})')
    if not report["removable_mounts"]:
        lines.append("  발견되지 않음")
    lines.append("설치된 Proton 호환 도구 (바로가기에서 선택된 도구는 미확인):")
    lines.extend(f'  {tool["kind"]}: {tool["path"]}' for tool in report["proton_tools"])
    if not report["proton_tools"]:
        lines.append("  발견되지 않음")
    lines.append("Steam Linux Runtime (폴더 이름만 확인, 내용은 미검증):")
    lines.extend(f'  {tool["name"]}: {tool["path"]}' for tool in report["runtime_tools"])
    if not report["runtime_tools"]:
        lines.append("  발견되지 않음")
    lines.extend("사전 점검: " + note for note in report["prerequisite_notes"])
    lines.append("Steam 프로필:")
    lines.extend(f'  {p["profile"]}: 런처 관련 바로가기 {p["launcher_shortcuts"]}개'
                 for p in report["profiles"])
    if not report["profiles"]:
        lines.append("  발견되지 않음")
    for case in report["cases"]:
        lines.append("")
        build = "일반 빌드" if case["build"] == "production" else "테스트 빌드 (선택 사항)"
        lines.append(f'{build}: {STATUS[case["status"]]}')
        if case["status"] != "multiple_installed":
            lines.extend("  설치 후보: " + path for path in case["installed_candidates"])
        lines.extend("  연결 근거: " + reason for reason in case["evidence"])
        lines.extend("  확인 필요: " + reason for reason in case["reasons"])
        if "target" in case:
            lines.append("  Target (대상): " + case["target"])
            lines.append("  Start In (시작 위치): " + case["start_in"])
        lines.append("  다음 단계: " + case["manual_step"])
    lines.extend("주의: " + warning for warning in report["warnings"])
    lines.append("Steam이 실행 중이면 결과는 잠정적입니다. 이 도우미는 아무것도 변경하지 않습니다.")
    return "\n".join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(description="SteamOS POE2 런처 읽기 전용 경로 검사")
    parser.add_argument("--json", action="store_true", help="JSON 출력")
    parser.add_argument("--home", type=Path, help="검사할 홈 경로 (기본: 현재 사용자)")
    parser.add_argument("--mountinfo", type=Path, default=Path("/proc/self/mountinfo"),
                        help="마운트 정보 파일")
    args = parser.parse_args(argv)
    xdg = os.environ.get("XDG_DATA_HOME") if args.home is None else None
    report = inspect_system(args.home or Path.home(), args.mountinfo, Path(xdg) if xdg else None)
    print(json.dumps(report, ensure_ascii=False, indent=2) if args.json else render(report))
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
