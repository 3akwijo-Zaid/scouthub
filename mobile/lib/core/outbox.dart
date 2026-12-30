import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api_client.dart';
import 'models.dart';

/// Observations written at the ground, where the network is bad. Each one is saved in the phone first, then sent.
/// It leaves the phone only once the server has answered that it has it.
class Outbox extends ChangeNotifier {
  Outbox(this._api, this._preferences, this._folder);

  final ApiClient _api;
  final SharedPreferences _preferences;

  /// Where the photos wait.
  final Future<Directory> Function() _folder;

  String? _owner;
  List<Observation> waiting = [];
  bool _sending = false;

  /// Goes up each time the server accepts something, so that lists know they are out of date.
  int sent = 0;

  /// The box of one user: another account on the same phone does not send his notes.
  void open(String? email) {
    if (_owner == email) return;
    _owner = email;
    waiting = email == null
        ? []
        : [for (final o in _preferences.getStringList('outbox.$email') ?? const <String>[]) Observation.fromJson(jsonDecode(o) as Json)];
    notifyListeners();
    if (waiting.isNotEmpty) flush();
  }

  /// Returns true when the server already has it, false when it waits for the network.
  Future<bool> add(Observation observation) async {
    waiting = [observation, ...waiting];
    await _save();
    await flush();
    return waiting.every((o) => o.clientId != observation.clientId);
  }

  Future<String> keepPhoto(Uint8List bytes) async {
    final file = File('${(await _folder()).path}/${newId()}.jpg');
    await file.writeAsBytes(bytes, flush: true);
    return file.path;
  }

  Future<void> discard(Observation observation) async {
    waiting = [for (final o in waiting) if (o.clientId != observation.clientId) o];
    await _save();
    await _forgetPhoto(observation);
  }

  /// Sends what waits, the oldest first. Stops at the first network failure.
  Future<void> flush() async {
    if (_sending || _owner == null) return;
    _sending = true;
    final owner = _owner;
    try {
      final tried = <String>{};
      while (_owner == owner) {
        // read again each time: one may be added while another leaves
        final o = waiting.reversed.where((o) => tried.add(o.clientId)).firstOrNull;
        if (o == null) return;
        try {
          final photo = o.photoPath == null ? null : File(o.photoPath!);
          final bytes = photo != null && photo.existsSync() ? await photo.readAsBytes() : null;
          await _api.post<Object?>('/observations', o.toRequest(photo: bytes == null ? null : base64Encode(bytes)));
          sent++;
          await discard(o);
        } on ApiError catch (e) {
          // out of network, server down or session over: later. Refused: say why, keep it, try the next one
          if (e.offline || e.status! >= 500 || e.status == 401) return;
          waiting = [for (final w in waiting) w.clientId == o.clientId ? w.refused(e.message) : w];
          await _save();
        }
      }
    } finally {
      _sending = false;
    }
  }

  Future<void> _save() async {
    notifyListeners();
    if (_owner != null) await _preferences.setStringList('outbox.$_owner', [for (final o in waiting) jsonEncode(o.toStorage())]);
  }

  static Future<void> _forgetPhoto(Observation o) async {
    try {
      if (o.photoPath != null) await File(o.photoPath!).delete();
    } on FileSystemException {
      // already gone
    }
  }

  /// Random UUID (version 4).
  static String newId() {
    final random = Random.secure();
    final b = List.generate(16, (_) => random.nextInt(256));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    final hex = b.map((v) => v.toRadixString(16).padLeft(2, '0')).join();
    return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
  }
}
