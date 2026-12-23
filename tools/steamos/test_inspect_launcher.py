import contextlib
import io
import json
import os
import struct
import tempfile
import unittest
from pathlib import Path

from tools.steamos import inspect_launcher as helper


def binary_vdf(mapping):
    data = bytearray()
    for key, value in mapping.items():
        encoded = key.encode() + b"\0"
        if isinstance(value, dict):
            data += b"\0" + encoded + binary_vdf(value)
        elif isinstance(value, int):
            data += b"\x02" + encoded + struct.pack("<I", value)
        else:
            data += b"\x01" + encoded + value.encode("utf-8") + b"\0"
    return bytes(data) + b"\x08"


def vdf_quote(value):
    return '"' + str(value).replace("\\", "\\\\").replace('"', '\\"') + '"'


class InspectorTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name).resolve()
        self.steam = self.home / ".local/share/Steam"
        self.steam.mkdir(parents=True)
        self.mountinfo = self.home / "mountinfo"
        self.mountinfo.write_text("", encoding="utf-8")
        self.profile = "123456789"
        self.appid = 3456789012

    def write_shortcuts(self, records, profile=None):
        path = self.steam / "userdata" / (profile or self.profile) / "config/shortcuts.vdf"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(binary_vdf({"shortcuts": {
            str(index): record for index, record in enumerate(records)
        }}))
        return path

    def setup_record(self, appid=None, test=False):
        name = "poe2-kakao-launcher-test" if test else "poe2-kakao-launcher"
        return {
            "appid": self.appid if appid is None else appid,
            "AppName": "private-account-display-name",
            "Exe": f'"{self.home / "Downloads" / (name + "-v0.1.14-setup.exe")}"',
            "StartDir": f'"{self.home / "Downloads"}"',
            "LaunchOptions": "private-launch-options",
            "tags": {"0": "private-tag"},
        }

    def prefix(self, appid, test=False, library=None):
        name = "POE2LauncherTest" if test else "POE2Launcher"
        exe = "poe2-kakao-launcher-test.exe" if test else "poe2-kakao-launcher.exe"
        target = (library or self.steam) / "steamapps/compatdata" / str(appid) / "pfx/drive_c" / name / exe
        target.parent.mkdir(parents=True, exist_ok=True)
        target.touch()
        return target

    def run_cli(self, json_output=True):
        args = ["--home", str(self.home), "--mountinfo", str(self.mountinfo)]
        if json_output:
            args.append("--json")
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            self.assertEqual(helper.main(args), 0)
        return json.loads(output.getvalue()) if json_output else output.getvalue()

    def test_prerequisite_notes_when_no_proton_or_runtime_is_installed(self):
        report = self.run_cli()
        self.assertEqual(report["proton_tools"], [])
        self.assertEqual(report["runtime_tools"], [])
        self.assertEqual(len(report["prerequisite_notes"]), 2)
        self.assertIn("Proton", report["prerequisite_notes"][0])
        self.assertIn("Runtime", report["prerequisite_notes"][1])
        self.assertIn("사전 점검", self.run_cli(json_output=False))

    def test_runtime_folders_in_a_library_are_listed_without_notes(self):
        common = self.steam / "steamapps/common"
        proton = common / "Proton - Experimental"
        runtime = common / "SteamLinuxRuntime_sniper"
        for folder in (proton, runtime, common / "OtherGame"):
            folder.mkdir(parents=True)
        (proton / "proton").touch()
        (proton / "toolmanifest.vdf").touch()
        (runtime / "toolmanifest.vdf").touch()
        names = {"Proton 9.0 (Beta)", "Proton 10.0", "Proton 11.0", proton.name}
        for name in names - {proton.name}:
            (common / name).mkdir()
            (common / name / "proton").touch()
            (common / name / "toolmanifest.vdf").touch()
        report = self.run_cli()
        self.assertEqual({Path(tool["path"]).name for tool in report["proton_tools"]}, names)
        self.assertEqual([tool["name"] for tool in report["runtime_tools"]], ["SteamLinuxRuntime_sniper"])
        self.assertEqual(report["prerequisite_notes"], [])

    def test_prerequisite_check_does_not_modify_anything(self):
        runtime = self.steam / "steamapps/common/SteamLinuxRuntime_sniper"
        runtime.mkdir(parents=True)

        def snapshot():
            return sorted(
                (str(path.relative_to(self.home)), path.stat().st_mtime_ns)
                for path in self.home.rglob("*")
            )

        before = snapshot()
        self.run_cli()
        self.assertEqual(snapshot(), before)

    def test_installed_setup_mapping_uses_stored_unsigned_appid_and_actual_file(self):
        target = self.prefix(self.appid)
        self.prefix(1234)
        self.write_shortcuts([self.setup_record()])
        report = self.run_cli()
        production, test = report["cases"]
        self.assertEqual(report["status"], "installed")
        self.assertEqual(production["status"], "installed")
        self.assertEqual(production["target"], f'"{target}"')
        self.assertEqual(production["start_in"], f'"{target.parent}{os.sep}"')
        self.assertEqual(len(production["installed_candidates"]), 2)
        self.assertEqual(test["status"], "not_found")
        human = self.run_cli(json_output=False)
        self.assertIn(f'Target (대상): "{target}"', human)
        self.assertIn(f'Start In (시작 위치): "{target.parent}{os.sep}"', human)
        for text in (human, json.dumps(report, ensure_ascii=False)):
            for private in (self.profile, "private-account-display-name", "private-launch-options", "private-tag"):
                self.assertNotIn(private, text)

    def test_direct_installed_path_is_evidence_without_appid_folder(self):
        target = self.prefix(9999)
        record = self.setup_record()
        record["Exe"] = f'"{target}"'
        record["StartDir"] = f'"{target.parent}{os.sep}"'
        self.write_shortcuts([record])
        case = self.run_cli()["cases"][0]
        self.assertEqual(case["status"], "installed")
        self.assertEqual(case["target"], f'"{target}"')

    def test_start_dir_alone_references_test_build(self):
        target = self.prefix(self.appid, test=True)
        self.write_shortcuts([{
            "appid": self.appid, "Exe": "/home/deck/renamed.exe", "StartDir": str(target.parent),
        }])
        production, test = self.run_cli()["cases"]
        self.assertEqual(production["status"], "not_found")
        self.assertEqual(test["status"], "installed")
        self.assertEqual(test["target"], f'"{target}"')

    def test_installer_names(self):
        for name, counts in [
            ("POE2-Launcher.v0.1.14.4", [0, 1]),
            ("POE2-Launcher.v0.1.14", [0, 0]),
            ("poe2-kakao-launcher-test-v0.1.14-setup", [0, 1]),
            ("poe2-kakao-launcher-setup", [1, 0]),
        ]:
            for suffix in ("", " (1)", "(1)"):
                with self.subTest(name=name, suffix=suffix):
                    record = self.setup_record()
                    record["Exe"] = f'"/Downloads/{name}{suffix}.exe"'
                    self.write_shortcuts([record])
                    self.assertEqual([c["shortcut_count"] for c in self.run_cli()["cases"]], counts)

    def test_setup_registered_without_installed_file(self):
        self.write_shortcuts([self.setup_record()])
        (self.steam / "steamapps/compatdata" / str(self.appid) / "pfx").mkdir(parents=True)
        report = self.run_cli()
        self.assertEqual(report["status"], "setup_registered_not_installed")
        self.assertNotIn("target", report["cases"][0])

    def test_nothing_found_ignores_unrelated_shortcuts(self):
        self.write_shortcuts([{"appid": 99, "Exe": "/home/deck/other.exe", "StartDir": "/home/deck"}])
        report = self.run_cli()
        self.assertEqual(report["status"], "not_found")
        self.assertEqual(report["profiles"][0]["launcher_shortcuts"], 0)

    def test_unlinked_install_is_not_inferred_from_unique_candidate(self):
        self.prefix(3333)
        self.write_shortcuts([self.setup_record()])
        case = self.run_cli()["cases"][0]
        self.assertEqual(case["status"], "ambiguous")
        self.assertNotIn("target", case)

    def test_install_without_any_shortcut_requires_manual_verification(self):
        target = self.prefix(self.appid)
        case = self.run_cli()["cases"][0]
        self.assertEqual(case["status"], "ambiguous")
        self.assertEqual(case["installed_candidates"], [str(target)])
        self.assertNotIn("target", case)

    def test_multiple_installed_requires_distinct_shortcuts_and_prefixes(self):
        ids = [1234, 5678]
        paths = [self.prefix(i, test=True) for i in ids]
        records = [self.setup_record(i, test=True) for i in ids]
        self.write_shortcuts(records)
        report = self.run_cli()
        self.assertEqual(report["status"], "multiple_installed")
        case = report["cases"][1]
        self.assertEqual(case["status"], "multiple_installed")
        self.assertNotIn("target", case)
        self.assertNotIn("start_in", case)
        output = self.run_cli(False)
        for i, path in zip(ids, paths):
            self.assertIn(f"바로가기 {i} → {path}", output)
        for other in (1234, 9999):
            records[1]["appid"] = other
            self.write_shortcuts(records)
            self.assertEqual(self.run_cli()["status"], "ambiguous")

    def test_duplicate_shortcuts_require_manual_selection(self):
        self.prefix(self.appid)
        self.write_shortcuts([self.setup_record(), self.setup_record()])
        case = self.run_cli()["cases"][0]
        self.assertEqual(case["status"], "ambiguous")
        self.assertNotIn("start_in", case)

    def test_conflicting_id_and_target_path_are_ambiguous(self):
        self.prefix(self.appid)
        target = self.prefix(3333)
        record = self.setup_record()
        record["Exe"] = str(target)
        self.write_shortcuts([record])
        case = self.run_cli()["cases"][0]
        self.assertEqual(case["status"], "ambiguous")
        self.assertNotIn("target", case)

    def test_multiple_profiles_never_suggest_a_paste_target(self):
        self.prefix(self.appid)
        self.write_shortcuts([self.setup_record()])
        self.write_shortcuts([], profile="987654321")
        report = self.run_cli()
        self.assertEqual(report["status"], "multiple_profiles")
        self.assertEqual(len(report["profiles"]), 2)
        self.assertNotIn("target", report["cases"][0])
        text = json.dumps(report, ensure_ascii=False)
        self.assertNotIn(self.profile, text)
        self.assertNotIn("987654321", text)

    def test_corrupt_shortcuts_are_not_treated_as_empty(self):
        self.prefix(self.appid)
        path = self.write_shortcuts([self.setup_record()])
        path.write_bytes(path.read_bytes()[:-2])
        report = self.run_cli()
        self.assertEqual(report["status"], "ambiguous")
        self.assertTrue(report["warnings"])
        self.assertNotIn("target", report["cases"][0])

    def register_library(self, path, legacy=False):
        config = self.steam / "steamapps/libraryfolders.vdf"
        config.parent.mkdir(parents=True, exist_ok=True)
        value = vdf_quote(path)
        entry = value if legacy else f'{{ "path" {value} "apps" {{ "123" "456" }} }}'
        config.write_text(f'// Steam library folders\n"libraryfolders" {{ "1" {entry} }}', encoding="utf-8")

    def test_registered_sd_library_and_test_build_and_proton_tools(self):
        sd = self.home / "deck SD"
        self.register_library(sd)
        target = self.prefix(self.appid, test=True, library=sd)
        mount = str(sd).replace("\\", r"\134").replace(" ", r"\040")
        self.mountinfo.write_text(f"42 1 179:1 / {mount} rw - ext4 /dev/mmcblk0p1 rw\n", encoding="utf-8")
        self.write_shortcuts([self.setup_record(test=True)])
        protons = [sd / "steamapps/common/Proton 9.0", self.steam / "compatibilitytools.d/GE-Proton9-25"]
        for proton in protons:
            proton.mkdir(parents=True)
            (proton / "proton").touch()
            (proton / "toolmanifest.vdf").touch()
        report = self.run_cli()
        self.assertEqual(report["steam_roots"], [str(self.steam)])
        self.assertIn(str(sd), report["libraries"])
        self.assertEqual(report["removable_mounts"], [
            {"path": str(sd), "kind": "sd", "filesystem": "ext4", "read_only": False},
        ])
        self.assertEqual({tool["kind"]: tool["path"] for tool in report["proton_tools"]},
                         {"Proton": str(protons[0]), "GE-Proton": str(protons[1])})
        self.assertEqual(report["cases"][0]["status"], "not_found")
        self.assertEqual(report["cases"][1]["target"], f'"{target}"')

    def test_duplicate_appid_across_libraries_is_ambiguous(self):
        library = self.home / "extra library"
        self.register_library(library, legacy=True)
        self.prefix(self.appid)
        (library / "steamapps/compatdata" / str(self.appid)).mkdir(parents=True)
        self.write_shortcuts([self.setup_record()])
        case = self.run_cli()["cases"][0]
        self.assertEqual(case["status"], "ambiguous")
        self.assertNotIn("target", case)

    def test_symlinked_prefix_keeps_observed_appid_folder_evidence(self):
        target = self.home / "moved-prefix/pfx/drive_c/POE2Launcher/poe2-kakao-launcher.exe"
        target.parent.mkdir(parents=True)
        target.touch()
        link = self.steam / "steamapps/compatdata" / str(self.appid)
        link.parent.mkdir(parents=True)
        try:
            link.symlink_to(self.home / "moved-prefix", target_is_directory=True)
        except OSError as error:
            if getattr(error, "winerror", None) == 1314:
                self.skipTest("Windows directory symlink creation privilege unavailable")
            raise
        self.write_shortcuts([self.setup_record()])
        case = self.run_cli()["cases"][0]
        self.assertEqual(case["status"], "installed")
        self.assertEqual(case["target"], f'"{target}"')

    def test_missing_registered_library_produces_explicit_warning(self):
        self.register_library(self.home / "unmounted")
        self.prefix(self.appid)
        self.write_shortcuts([self.setup_record()])
        report = self.run_cli()
        self.assertEqual(report["status"], "ambiguous")
        self.assertTrue(report["warnings"])
        self.assertNotIn("target", report["cases"][0])

    def test_read_only_preserves_fixture_contents_and_directory_entries(self):
        self.prefix(self.appid)
        self.write_shortcuts([self.setup_record()])
        config = self.steam / "config/config.vdf"
        config.parent.mkdir()
        config.write_bytes(b"do not modify")

        def snapshot():
            return {str(path.relative_to(self.home)): (
                path.read_bytes(), path.stat().st_mtime_ns
            ) if path.is_file() else None for path in self.home.rglob("*")}

        before = snapshot()
        self.assertEqual(self.run_cli()["status"], "installed")
        self.assertEqual(snapshot(), before)


if __name__ == "__main__":
    unittest.main()
