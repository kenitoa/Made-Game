using UnrealBuildTool;

public class Astranoid : ModuleRules
{
    public Astranoid(ReadOnlyTargetRules target) : base(target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new[] {
            "Core", "CoreUObject", "Engine", "InputCore", "Json", "ProceduralMeshComponent",
            "Slate", "SlateCore", "UMG"
        });
    }
}
