using UnrealBuildTool;

public class AstranoidTarget : TargetRules
{
    public AstranoidTarget(TargetInfo target) : base(target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.V6;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_7;
        ExtraModuleNames.Add("Astranoid");
    }
}
