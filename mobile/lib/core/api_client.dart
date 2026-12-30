import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'pocket.dart';

/// Error shown as is: the API writes its messages for the user (RFC 7807, `detail`).
class ApiError implements Exception {
  const ApiError(this.message, {this.status});

  final String message;

  /// Null when the server was not reached.
  final int? status;

  bool get offline => status == null;

  @override
  String toString() => message;
}

/// iOS asks before an app may talk to a computer of the same Wi-Fi, and sees its own computer as localhost.
bool get onIphone => defaultTargetPlatform == TargetPlatform.iOS;

/// One HTTP client for the app: address of the server, token on every request, readable errors.
class ApiClient {
  ApiClient(this._preferences, {Dio? dio, this.pocket}) : _dio = dio ?? Dio() {
    _dio.options
      ..baseUrl = _preferences.getString(_key) ?? _default
      ..connectTimeout = const Duration(seconds: 6)
      ..receiveTimeout = const Duration(seconds: 20)
      ..sendTimeout = const Duration(seconds: 40);
  }

  /// 10.0.2.2 is the computer seen from the Android emulator, localhost from the iPhone simulator. On a real phone the user types the
  /// address of the computer, or the app is built with --dart-define=API_URL=…
  static const _built = String.fromEnvironment('API_URL');
  static final _default = _built.isNotEmpty ? _built : 'http://${onIphone ? 'localhost' : '10.0.2.2'}:8080/api';
  static const _key = 'server';

  final Dio _dio;
  final SharedPreferences _preferences;

  /// Answers kept in the phone, for when the server cannot be reached.
  final Pocket? pocket;

  /// True since the server stopped answering: what is on screen comes from the phone.
  final offline = ValueNotifier(false);
  DateTime _lost = DateTime(2000);

  String? token;

  /// Called when the server refuses the token of a logged-in user.
  void Function()? onExpired;

  String get server => _dio.options.baseUrl;

  /// Has the address been typed, or built in the app? If not, a real phone has nothing to talk to yet.
  bool get serverChosen => _built.isNotEmpty || _preferences.containsKey(_key);

  Future<void> setServer(String typed) async {
    final before = server;
    _dio.options.baseUrl = normalise(typed);
    if (server != before) pocket?.clear();
    await _preferences.setString(_key, server);
  }

  /// "192.168.1.20" → "http://192.168.1.20:8080/api"
  static String normalise(String typed) {
    var text = typed.trim();
    if (!text.contains('://')) text = 'http://$text';
    final uri = Uri.parse(text);
    if (uri.host.isEmpty) throw const FormatException('Adresse vide');
    final path = uri.path.replaceAll(RegExp(r'/+$'), '');
    return Uri(
      scheme: uri.scheme,
      host: uri.host,
      port: uri.hasPort ? uri.port : (uri.scheme == 'https' ? null : 8080),
      path: path.isEmpty ? '/api' : path,
    ).toString();
  }

  Future<T> get<T>(String path, {Map<String, Object?>? query}) => _send('GET', path, query: query);
  Future<T> post<T>(String path, [Object? body]) => _send('POST', path, body: body);
  Future<T> patch<T>(String path, [Object? body]) => _send('PATCH', path, body: body);
  Future<T> put<T>(String path, [Object? body]) => _send('PUT', path, body: body);
  Future<T> delete<T>(String path) => _send('DELETE', path);

  /// Like [get], but the answer stays in the phone and is given again when the server cannot be reached.
  Future<T> kept<T>(String path, {Map<String, Object?>? query}) async {
    final key = keyOf(path, query);
    // a weak network takes seconds to fail: do not make every page wait for it
    if (offline.value && DateTime.now().difference(_lost) < const Duration(seconds: 15)) {
      final known = pocket?.find(key);
      if (known is T) return known;
    }
    try {
      final answer = await get<T>(path, query: query);
      pocket?.keep(key, answer);
      return answer;
    } on ApiError catch (e) {
      final known = e.offline ? pocket?.find(key) : null;
      if (known is T) return known;
      rethrow;
    }
  }

  static String keyOf(String path, [Map<String, Object?>? query]) => [path, for (final e in (query ?? const <String, Object?>{}).entries) '${e.key}=${e.value}'].join(' ');

  Future<T> _send<T>(String method, String path, {Object? body, Map<String, Object?>? query}) async {
    final sent = token;
    try {
      final response = await _dio.request<Object?>(
        path,
        data: body,
        queryParameters: {
          for (final e in (query ?? const <String, Object?>{}).entries)
            if (e.value != null) e.key: e.value,
        },
        options: Options(method: method, headers: {if (sent != null) 'Authorization': 'Bearer $sent'}),
      );
      offline.value = false;
      return response.data as T;
    } on DioException catch (e) {
      final status = e.response?.statusCode;
      offline.value = status == null;
      if (status == null) _lost = DateTime.now();
      if (status == 401 && sent != null && sent == token && !path.startsWith('/auth/google')) onExpired?.call();
      throw _readable(e);
    }
  }

  /// A picture, or null when there is none. Public addresses that redirect elsewhere: the token stays home.
  Future<Uint8List?> picture(String path) async {
    try {
      final response = await _dio.get<List<int>>(path, options: Options(responseType: ResponseType.bytes));
      final bytes = response.data;
      if (bytes == null || bytes.isEmpty) return null;
      pocket?.keepBytes(path, bytes);
      return Uint8List.fromList(bytes);
    } on DioException {
      return pocket?.findBytes(path); // without it, the poster shows the initials
    }
  }

  /// A photo that belongs to an observation: only for logged-in users.
  Future<Uint8List?> privatePicture(String path) async {
    try {
      final response = await _dio.get<List<int>>(
        path,
        options: Options(responseType: ResponseType.bytes, headers: {'Authorization': 'Bearer $token'}),
      );
      return Uint8List.fromList(response.data ?? const []);
    } on DioException {
      return null;
    }
  }

  static ApiError _readable(DioException e) {
    final response = e.response;
    if (response == null) {
      return ApiError(
        onIphone
            ? 'Serveur injoignable. Vérifiez l’adresse et le Wi-Fi, puis Réglages, Confidentialité, Réseau local : ScoutHub doit être autorisé.'
            : 'Serveur injoignable. Vérifiez le réseau et l’adresse du serveur.',
      );
    }
    final data = response.data;
    if (data is Map) {
      final errors = data['errors'];
      if (errors is Map && errors.isNotEmpty) return ApiError('${errors.values.first}', status: response.statusCode);
      if (data['detail'] is String) return ApiError(data['detail'] as String, status: response.statusCode);
    }
    return ApiError('Le serveur a répondu une erreur (${response.statusCode}). Réessayez dans un instant.', status: response.statusCode);
  }
}
