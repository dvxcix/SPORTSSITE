import AuthenticationServices
import CryptoKit
import SwiftUI

struct NativeAppleSignInButton: View {
    let account: AccountStore
    var linkToUser: UUID?
    var onOpen: () -> Void = {}
    var onLinked: () -> Void = {}

    @Environment(\.slipPalette) private var palette
    @State private var attempt: Attempt?

    private struct Attempt {
        let nonce: String
        let state: String
    }

    var body: some View {
        SignInWithAppleButton(.continue, onRequest: prepare, onCompletion: complete)
            .signInWithAppleButtonStyle(palette.colorScheme == .dark ? .white : .black)
            .frame(height: 52)
            .clipShape(.rect(cornerRadius: 15))
            .disabled(account.isBusy)
    }

    private func prepare(_ request: ASAuthorizationAppleIDRequest) {
        onOpen()
        attempt = nil
        guard let nonce = try? ProviderSignIn.randomValue(),
              let state = try? ProviderSignIn.randomValue() else { return }
        attempt = Attempt(nonce: nonce, state: state)
        request.requestedScopes = [.email]
        request.nonce = SHA256.hash(data: Data(nonce.utf8)).map { String(format: "%02x", $0) }.joined()
        request.state = state
    }

    private func complete(_ result: Result<ASAuthorization, any Error>) {
        defer { attempt = nil }
        switch result {
        case .failure(let error):
            if (error as? ASAuthorizationError)?.code != .canceled {
                account.appleSignInFailed()
            }
        case .success(let authorization):
            guard let attempt, let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
                  credential.state == attempt.state,
                  let token = credential.identityToken.flatMap({ String(data: $0, encoding: .utf8) }),
                  let code = credential.authorizationCode.flatMap({ String(data: $0, encoding: .utf8) }) else {
                account.appleSignInFailed()
                return
            }
            Task {
                let proof = AccountAPI.AppleProof(identityToken: token, authorizationCode: code, nonce: attempt.nonce)
                if let linkToUser {
                    if await account.linkApple(proof, userID: linkToUser) { onLinked() }
                } else {
                    await account.signInWithApple(proof, credentialID: credential.user)
                }
            }
        }
    }
}
