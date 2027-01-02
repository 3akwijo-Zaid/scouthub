import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'api_client.dart';
import 'models.dart';

/// Where the token sleeps: the phone's keystore, never plain preferences.
abstract class Vault {
  Future<String?> read();
  Future<void> write(String? value);
}

class SecureVault implements Vault {
  static const _key = 'session';
  final _storage = const FlutterSecureStorage();

  @override
  Future<String?> read() async {
    try {
      return await _storage.read(key: _key);
    } on Exception {
      return null; // unreadable after a restore on another phone: log in again
    }
  }

  @override
  Future<void> write(String? value) async {
    try {
      await (value == null ? _storage.delete(key: _key) : _storage.write(key: _key, value: value));
    } on Exception {
      // an iPhone build signed without a keychain: the session then lasts until the app is closed
    }
  }
}

/// Who is logged in. The router listens to it.
class Session extends ChangeNotifier {
  Session(this._api, this._vault) {
    _api.onExpired = () => _end('Votre session a expiré, reconnectez-vous.');
  }

  final ApiClient _api;
  final Vault _vault;

  /// Called before the token is cleared, so the phone can unregister its push token.
  Future<void> Function()? beforeLogout;
  bool _ending = false;

  User? user;

  /// Why the user is back on the login page.
  String? notice;

  bool get loggedIn => user != null;

  /// At start-up. Without network the app still opens on what it knows.
  Future<void> restore() async {
    final raw = await _vault.read();
    if (raw == null) return;
    final saved = jsonDecode(raw) as Json;
    if (DateTime.parse(saved['expiresAt'] as String).isBefore(DateTime.now())) {
      await _vault.write(null);
      return;
    }
    _api.token = saved['token'] as String;
    user = User.fromJson(saved['user'] as Json);
  }

  Future<void> login(String email, String password) async => _start(await _api.post<Json>('/auth/login', {'email': email.trim(), 'password': password}));

  Future<void> register(String name, String email, String password) async => _start(
    await _api.post<Json>('/auth/register', {'email': email.trim(), 'password': password, if (name.trim().isNotEmpty) 'fullName': name.trim()}),
  );

  /// Google client id for this phone, null while the administrator has not set it.
  Future<String?> googleClientId() async => (await _api.get<Json>('/auth/google'))[onIphone ? 'iosClientId' : 'clientId'] as String?;

  /// [password] links Google to an account that already has one; the API answers 409 to ask for it.
  Future<void> google(String credential, {String? password}) async =>
      _start(await _api.post<Json>('/auth/google', {'credential': credential, 'password': ?password}));

  Future<void> logout() => _end(null);

  Future<void> _start(Json response) async {
    _api.token = response['token'] as String;
    user = User.fromJson(response['user'] as Json);
    notice = null;
    await _vault.write(jsonEncode({'token': _api.token, 'expiresAt': response['expiresAt'], 'user': user!.toJson()}));
    notifyListeners();
  }

  Future<void> _end(String? why) async {
    if (user == null || _ending) return;
    _ending = true;
    try {
      await beforeLogout?.call();
    } catch (_) {
      // logging out must always work, even without a network
    } finally {
      _ending = false;
    }
    _api.token = null;
    user = null;
    notice = why;
    notifyListeners();
    await _vault.write(null);
  }
}
