using UnrealBuildTool;

public class AstranoidEditor : ModuleRules
{
    public AstranoidEditor(ReadOnlyTargetRules target) : base(target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PrivateDependencyModuleNames.AddRange(new[] {
            "Core", "CoreUObject", "Engine", "UnrealEd", "AssetRegistry",
            "MeshDescription", "StaticMeshDescription", "MaterialEditor"
        });
    }
}
