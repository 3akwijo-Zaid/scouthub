import 'dart:convert';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:scouthub_mobile/features/auth/google.dart';

const id = '1234-iphone.apps.googleusercontent.com', scheme = 'com.googleusercontent.apps.1234-iphone';

/// Google's token address, in memory.
class FakeGoogle implements HttpClientAdapter {
  Map<String, String>? sent;
  int status = 200;

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<Uint8List>? body, Future<void>? cancelFuture) async {
    expect(options.uri.toString(), 'https://oauth2.googleapis.com/token');
    sent = Uri.splitQueryString(utf8.decode([await for (final part in body!) ...part]));
    return ResponseBody.fromString(jsonEncode(status == 200 ? {'id_token': 'signed'} : {'error': 'invalid_grant'}), status, headers: {
      Headers.contentTypeHeader: ['application/json'],
    });
  }

  @override
  void close({bool force = false}) {}
}

/// Google sign-in of the iPhone app, with Safari and Google replaced.
void main() {
  final messenger = TestWidgetsFlutterBinding.ensureInitialized().defaultBinaryMessenger;
  const channel = MethodChannel('scouthub/browser');
  late FakeGoogle google;
  late Dio dio;
  late Uri opened;

  void safari(Object? Function() answer) => messenger.setMockMethodCallHandler(channel, (call) async {
    final arguments = call.arguments as Map;
    expect(arguments['scheme'], scheme);
    opened = Uri.parse(arguments['url'] as String);
    return answer();
  });

  setUp(() {
    google = FakeGoogle();
    dio = Dio()..httpClientAdapter = google;
  });

  test('exchanges the code of Safari for a signed token', () async {
    safari(() => '$scheme:/oauthredirect?state=${opened.queryParameters['state']}&code=4%2Fabc');

    expect(await askGoogleInBrowser(id, dio: dio), 'signed');
    expect(opened.host, 'accounts.google.com');
    expect(google.sent, containsPair('code', '4/abc'));
    expect(google.sent, containsPair('redirect_uri', '$scheme:/oauthredirect'));
    final secret = google.sent!['code_verifier']!;
    expect(secret.length, greaterThanOrEqualTo(43));
    expect(opened.queryParameters['code_challenge'], base64Url.encode(sha256.convert(ascii.encode(secret)).bytes).replaceAll('=', ''));
  });

  test('closing the window is not an error', () async {
    safari(() => null);
    expect(await askGoogleInBrowser(id, dio: dio), isNull);
    safari(() => '$scheme:/oauthredirect?error=access_denied');
    expect(await askGoogleInBrowser(id, dio: dio), isNull);
  });

  test('refuses an answer to another request, and says when Google refuses', () async {
    safari(() => '$scheme:/oauthredirect?state=other&code=abc');
    await expectLater(askGoogleInBrowser(id, dio: dio), throwsA(isA<GoogleProblem>()));
    expect(google.sent, isNull);

    google.status = 400;
    safari(() => '$scheme:/oauthredirect?state=${opened.queryParameters['state']}&code=abc');
    await expectLater(askGoogleInBrowser(id, dio: dio), throwsA(isA<GoogleProblem>()));
  });
}
