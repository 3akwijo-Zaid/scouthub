import 'dart:convert';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../../core/api_client.dart';

/// Google did not answer, or refused the client id. The message is for the user.
class GoogleProblem implements Exception {
  const GoogleProblem(this.message);

  final String message;
}

/// The token Google signs for [clientId], or null when the user closes the window.
Future<String?> askGoogle(String clientId) => onIphone ? askGoogleInBrowser(clientId) : _askGoogleOnAndroid(clientId);

Future<void>? _ready;

Future<String?> _askGoogleOnAndroid(String clientId) async {
  try {
    // once per run of the app, with the web client id: the API checks that the token is meant for it
    await (_ready ??= GoogleSignIn.instance.initialize(serverClientId: clientId));
    return (await GoogleSignIn.instance.authenticate()).authentication.idToken;
  } on GoogleSignInException catch (e) {
    if (e.code == GoogleSignInExceptionCode.canceled) return null;
    throw const GoogleProblem('Google n’a pas pu vous connecter. Vérifiez la configuration Android décrite dans le README, ou utilisez votre e-mail.');
  }
}

const _browser = MethodChannel('scouthub/browser');

/// On iPhone, Google's kit wants the client id built in the app. The same sign-in through Safari takes it from the server.
/// Authorization code with PKCE: a code caught on the way back is worth nothing without the secret kept here.
Future<String?> askGoogleInBrowser(String clientId, {Dio? dio}) async {
  final secret = _random(), state = _random();
  final scheme = clientId.split('.').reversed.join('.'), back = '$scheme:/oauthredirect';
  final url = Uri.https('accounts.google.com', '/o/oauth2/v2/auth', {
    'client_id': clientId,
    'redirect_uri': back,
    'response_type': 'code',
    'scope': 'openid email profile',
    'state': state,
    'code_challenge': base64Url.encode(sha256.convert(ascii.encode(secret)).bytes).replaceAll('=', ''),
    'code_challenge_method': 'S256',
    'prompt': 'select_account',
  });
  const problem = GoogleProblem('Google n’a pas pu vous connecter. Réessayez, ou utilisez votre e-mail.');
  try {
    final address = await _browser.invokeMethod<String>('open', {'url': '$url', 'scheme': scheme});
    if (address == null) return null;
    final answer = Uri.parse(address).queryParameters;
    if (answer['error'] == 'access_denied') return null;
    if (answer['state'] != state || answer['code'] == null) throw problem;
    final response = await (dio ?? Dio(BaseOptions(connectTimeout: const Duration(seconds: 10), receiveTimeout: const Duration(seconds: 10)))).post<Map<String, dynamic>>(
      'https://oauth2.googleapis.com/token',
      data: {'client_id': clientId, 'code': answer['code'], 'code_verifier': secret, 'grant_type': 'authorization_code', 'redirect_uri': back},
      options: Options(contentType: Headers.formUrlEncodedContentType),
    );
    return response.data?['id_token'] as String? ?? (throw problem);
  } on PlatformException {
    throw problem;
  } on DioException {
    throw problem;
  }
}

String _random() {
  final random = Random.secure();
  return base64Url.encode([for (var i = 0; i < 32; i++) random.nextInt(256)]).replaceAll('=', '');
}
