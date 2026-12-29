using UnrealBuildTool;

public class AstranoidEditorTarget : TargetRules
{
    public AstranoidEditorTarget(TargetInfo target) : base(target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.V6;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_7;
        ExtraModuleNames.Add("Astranoid");
        ExtraModuleNames.Add("AstranoidEditor");
    }
}
