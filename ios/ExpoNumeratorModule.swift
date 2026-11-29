import ExpoModulesCore
import Foundation

public class ExpoNumeratorModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ExpoNumeratorModule")

    Function("getPlatformInfo") {
      return [
        "platform": "ios",
        "moduleName": "ExpoNumeratorModule",
        "native": true
      ] as [String: Any]
    }

    Function("getPreferredLocale") {
      // BCP 47 drops ICU keywords such as "@rg=gbzzzz" or "@calendar=japanese"
      // that `identifier` can include and JavaScript cannot resolve.
      return Locale.autoupdatingCurrent.identifier(.bcp47)
    }

    Function("getNumberSeparators") { (locale: String?) -> [String: String] in
      let formatter = NumberFormatter()
      formatter.locale = locale.map { Locale(identifier: $0) } ?? Locale.autoupdatingCurrent

      return [
        "decimal": formatter.decimalSeparator ?? ".",
        "grouping": formatter.groupingSeparator ?? ","
      ]
    }
  }
}
